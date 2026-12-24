-- Favourites and recently sung songs. They belong to a device's anonymous user,
-- and go when it does.
create table public.favorites (
  user_id uuid not null,
  song_id uuid not null references public.songs on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, song_id)
);
create index favorites_song on public.favorites (song_id);
alter table public.favorites enable row level security;

create function public.list_favorites(p_user uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'data', jsonb_build_object('songs',
    coalesce(jsonb_agg(private.song_json(a) order by f.created_at desc), '[]')))
  from public.favorites f join private.available_songs a on a.id = f.song_id
  where f.user_id = p_user
$$;

-- Repeating it changes nothing, so it needs no command id.
create function public.set_favorite(p_user uuid, p_song uuid, p_saved boolean)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not p_saved then
    delete from public.favorites where user_id = p_user and song_id = p_song;
  else
    if not exists (select 1 from private.available_songs a where a.id = p_song) then
      return private.fail('SONG_UNAVAILABLE');
    end if;
    perform pg_advisory_xact_lock(hashtextextended('favorites:' || p_user, 0));
    if (select count(*) from public.favorites where user_id = p_user and song_id <> p_song) >= 200 then
      return private.fail('FAVORITES_FULL');
    end if;
    insert into public.favorites (user_id, song_id) values (p_user, p_song) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'data', '{}'::jsonb);
end $$;

-- What this person sang, in any room, each song once
create function public.list_recent_songs(p_user uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with sung as (
    select b.song_id, max(b.started_at) as last_sung
    from public.playbacks b
    join public.queue_items i on i.id = b.queue_item_id
    join public.session_members m on m.id = i.member_id
    where m.user_id = p_user and b.status not in ('active', 'failed')
    group by b.song_id
  ), latest as (
    select a, sung.last_sung from sung join private.available_songs a on a.id = sung.song_id
    order by sung.last_sung desc limit 30
  )
  select jsonb_build_object('ok', true, 'data', jsonb_build_object('songs',
    coalesce(jsonb_agg(private.song_json(a) order by last_sung desc), '[]'))) from latest
$$;

-- As before, but never forgets a song that somebody has saved.
create or replace function public.save_youtube_search(p_query text, p_videos jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  words text := left(private.search_key(p_query), 200);
  video record;
  ids text[];
begin
  select coalesce(array_agg(v ->> 'videoId' order by place), '{}') into ids
  from jsonb_array_elements(p_videos) with ordinality as x (v, place);
  -- Always in the same order, so that two searches cannot wait for each other
  for video in
    select v ->> 'videoId' as id, v ->> 'title' as title, v ->> 'channel' as channel
    from jsonb_array_elements(p_videos) v order by 1
  loop
    perform public.add_youtube_song(video.id, video.title, video.channel);
  end loop;
  insert into public.youtube_searches (key, video_ids) values (words, ids)
  on conflict (key) do update set video_ids = excluded.video_ids, searched_at = now();

  delete from public.youtube_searches where searched_at < now() - interval '30 days';
  delete from public.songs where id in (
    select s.id from public.songs s
    where s.status = 'linked' and s.updated_at < now() - interval '30 days'
      and not exists (select 1 from public.queue_items i where i.song_id = s.id)
      and not exists (select 1 from public.favorites f where f.song_id = s.id)
    limit 200);
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('songs', private.youtube_songs(ids)));
end $$;

grant execute on function
  public.list_favorites, public.set_favorite, public.list_recent_songs
to service_role;
