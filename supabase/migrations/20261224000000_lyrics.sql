-- Native karaoke: an instrumental file, our own lyrics and a background.
-- Design: docs/lyrics-engine-design.md.

update storage.buckets set allowed_mime_types =
  '{video/mp4,video/webm,audio/mpeg,audio/webm,image/jpeg,image/png,image/webp}'
where id = 'media';

alter table public.media_assets
  drop constraint media_assets_kind_check,
  drop constraint media_assets_mime_type_check,
  add constraint media_assets_kind_check check (case kind
    when 'video' then mime_type in ('video/mp4', 'video/webm')
    when 'instrumental' then mime_type in ('audio/mpeg', 'audio/webm')
    when 'background_image' then mime_type in ('image/jpeg', 'image/png', 'image/webp')
    when 'background_video' then mime_type in ('video/mp4', 'video/webm')
    else false end);

-- Every upload is a new version, so that a bad one can be taken back.
create table public.lyrics_tracks (
  id uuid primary key default gen_random_uuid(),
  media_source_id uuid not null references public.media_sources on delete cascade,
  version int not null check (version > 0),
  granularity text not null check (granularity in ('line', 'word', 'syllable')),
  -- The app checks the content with the contract before it is stored, and again
  -- before it is played.
  document jsonb not null check (jsonb_typeof(document -> 'lines') = 'array'
    and document ->> 'granularity' = granularity),
  source_format text not null check (source_format in ('lrc', 'json')),
  -- The file as it came, so that a better parser can read it again.
  source_text text not null check (char_length(source_text) <= 1000000),
  -- Corrects a whole file. Positive shows the lyrics earlier.
  offset_ms int not null default 0 check (offset_ms between -10000 and 10000),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (media_source_id, version)
);
create unique index lyrics_tracks_one_active on public.lyrics_tracks (media_source_id) where is_active;
alter table public.lyrics_tracks enable row level security;

-- A native song needs its music and its words.
create or replace function private.is_playable(m public.media_sources)
returns boolean language sql stable set search_path = ''
as $$
  select m.status = 'ready' and case m.provider
    when 'storage' then exists (
      select 1 from public.media_assets a where a.media_source_id = m.id
        and a.kind = case m.mode when 'native' then 'instrumental' else 'video' end)
      and (m.mode <> 'native' or exists (
        select 1 from public.lyrics_tracks l where l.media_source_id = m.id and l.is_active))
    when 'youtube' then coalesce(
      (select s.value = 'true' from public.system_settings s where s.key = 'youtube_enabled'), false)
    else false end
$$;

create or replace function public.get_player_media(
  p_user uuid, p_session uuid, p_lease uuid, p_playback uuid
) returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.karaoke_sessions;
  refused text;
  media jsonb;
begin
  select * into s from public.karaoke_sessions where id = p_session;
  refused := private.refusal(s, p_user, 'display');
  if refused is not null then return private.fail(refused); end if;
  if not private.holds_lease(p_session, p_lease) then return private.fail('LEASE_LOST'); end if;

  select jsonb_build_object('provider', m.provider, 'mode', m.mode, 'externalRef', m.external_ref,
    'durationMs', m.duration_ms,
    'assets', (select coalesce(jsonb_agg(jsonb_build_object(
        'kind', a.kind, 'bucket', a.bucket, 'path', a.path, 'mimeType', a.mime_type)), '[]')
      from public.media_assets a where a.media_source_id = m.id),
    -- Only for native songs. Other videos already have lyrics in the picture.
    'lyrics', (select jsonb_build_object('document', l.document, 'offsetMs', l.offset_ms)
      from public.lyrics_tracks l
      where l.media_source_id = m.id and l.is_active and m.mode = 'native'))
  into media
  from public.session_playback p
  join public.playbacks b on b.id = p.playback_id
  join public.media_sources m on m.id = b.media_source_id
  join public.rights_records r on r.id = m.rights_record_id
  where p.session_id = p_session and p.playback_id = p_playback
    and private.is_playable(m) and private.rights_are_current(r);
  if media is null then return private.fail('SONG_UNAVAILABLE'); end if;
  return jsonb_build_object('ok', true, 'data', media);
end $$;
