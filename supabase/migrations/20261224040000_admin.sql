-- The admin song library. Every function checks who is asking, and writes down
-- what they changed. Design: docs/admin.md.

------------------------------------------------------------------- who and what

create table public.app_admins (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null default 'editor' check (role in ('admin', 'editor')),
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;

create table public.audit_log (
  id bigint generated always as identity primary key,
  -- No reference, so that the record outlives the account
  actor_id uuid not null,
  action text not null,
  entity text not null,
  entity_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_log_entity on public.audit_log (entity_id, id desc);
alter table public.audit_log enable row level security;

-- What has been written down stays as it is.
create function private.keep_audit_log()
returns trigger language plpgsql set search_path = ''
as $$ begin raise exception 'The audit log cannot be changed'; end $$;
create trigger keep_audit_log before update or delete on public.audit_log
  for each row execute function private.keep_audit_log();

create function private.is_admin(p_actor uuid)
returns boolean language sql stable set search_path = ''
as $$ select exists (select 1 from public.app_admins a where a.user_id = p_actor) $$;

create function private.audit(p_actor uuid, p_action text, p_entity text, p_id uuid, p_detail jsonb default '{}')
returns void language sql volatile set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, detail)
  values (p_actor, p_action, p_entity, p_id, coalesce(p_detail, '{}'))
$$;

create function private.success(p_data jsonb)
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_object('ok', true, 'data', p_data) $$;

create function public.admin_me(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(jsonb_build_object(
    'role', (select role from public.app_admins where user_id = p_actor),
    'genres', (select jsonb_agg(jsonb_build_object('slug', slug, 'name', name) order by sort_order, name)
               from public.genres)));
end $$;

---------------------------------------------------------------------- publishing

-- While a source is being prepared, its length is not known yet.
alter table public.media_sources drop constraint media_sources_duration_known;
alter table public.media_sources add constraint media_sources_duration_known
  check (provider = 'youtube' or duration_ms is not null or status = 'draft');

create function private.can_be_published(p_song uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from private.playable_sources m
    join public.rights_records r on r.id = m.rights_record_id
    where m.song_id = p_song and private.rights_are_current(r))
$$;

-- The gate stands in the database, so that no code can walk around it.
create function private.check_publishing()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and old.status <> 'published' and not private.can_be_published(new.id) then
    raise exception 'A song needs a playable source with current rights' using errcode = 'KA001';
  end if;
  return new;
end $$;
create trigger check_publishing before update of status on public.songs
  for each row execute function private.check_publishing();

-- A source of our own is ready once everything it needs is there.
create function private.refresh_source(p_source uuid)
returns void language sql volatile set search_path = ''
as $$
  update public.media_sources m set status = case when m.duration_ms is not null and exists (
      select 1 from public.media_assets a where a.media_source_id = m.id
        and a.kind = case m.mode when 'native' then 'instrumental' else 'video' end)
    and (m.mode <> 'native' or exists (
      select 1 from public.lyrics_tracks l where l.media_source_id = m.id and l.is_active))
    then 'ready' else 'draft' end
  where m.id = p_source and m.provider = 'storage' and m.status in ('draft', 'ready')
$$;

--------------------------------------------------------------------------- songs

create function private.admin_song_json(s public.songs)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', s.id, 'number', s.song_number, 'title', s.title, 'artist', s.artist,
    'language', s.language, 'genre', (select slug from public.genres where id = s.genre_id),
    'year', s.release_year, 'explicit', s.is_explicit, 'status', s.status,
    'canPublish', private.can_be_published(s.id))
$$;

create function public.admin_list_songs(p_actor uuid, p_query text, p_status text, p_after jsonb, p_limit int)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  words text := private.search_key(coalesce(p_query, ''));
  answer jsonb;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  with page as (
    select s, s.title_key, s.song_number, row_number() over (order by s.title_key, s.song_number) as place
    from public.songs s
    where case when p_status is null then s.status <> 'linked' else s.status = p_status end
      and (words = '' or s.search_text like '%' || words || '%' or s.song_number::text = words)
      and (p_after is null or (s.title_key, s.song_number)
        > ((p_after ->> 'title') collate "C", (p_after ->> 'number')::int))
    order by s.title_key, s.song_number limit p_limit + 1
  )
  select jsonb_build_object(
    'songs', coalesce(jsonb_agg(private.admin_song_json(s) order by place) filter (where place <= p_limit), '[]'),
    'next', case when count(*) > p_limit then (
      select jsonb_build_object('title', title_key, 'number', song_number) from page where place = p_limit) end)
  into answer from page;
  return private.success(answer);
end $$;

create function private.admin_song_detail(p_song uuid)
returns jsonb language sql stable set search_path = ''
as $$
  select private.admin_song_json(s) || jsonb_build_object(
    'sources', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'provider', m.provider, 'mode', m.mode, 'videoId', m.external_ref,
        'durationMs', m.duration_ms, 'status', m.status, 'rightsId', m.rights_record_id,
        'rightsCurrent', private.rights_are_current(r),
        'assets', (select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'mimeType', a.mime_type, 'bytes', a.bytes)
            order by a.kind), '[]') from public.media_assets a where a.media_source_id = m.id),
        'lyrics', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'version', l.version,
            'granularity', l.granularity, 'lines', jsonb_array_length(l.document -> 'lines'),
            'offsetMs', l.offset_ms, 'isActive', l.is_active) order by l.version desc), '[]')
          from public.lyrics_tracks l where l.media_source_id = m.id)
      ) order by m.priority, m.created_at, m.id), '[]')
      from public.media_sources m join public.rights_records r on r.id = m.rights_record_id
      where m.song_id = s.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('action', h.action, 'at', h.created_at) order by h.id desc), '[]')
      from (select * from public.audit_log where entity_id = s.id order by id desc limit 10) h))
  from public.songs s where s.id = p_song
$$;

create function public.admin_get_song(p_actor uuid, p_song uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  answer := private.admin_song_detail(p_song);
  if answer is null then return private.fail('NOT_FOUND'); end if;
  return private.success(answer);
end $$;

-- Without a song it makes a new draft.
create function public.admin_save_song(p_actor uuid, p_song uuid, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  genre smallint := (select id from public.genres where slug = p_data ->> 'genre');
  saved uuid;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if p_data ->> 'genre' is not null and genre is null then return private.fail('INVALID_INPUT'); end if;
  if p_song is null then
    insert into public.songs (title, artist, language, genre_id, release_year, is_explicit)
    values (p_data ->> 'title', p_data ->> 'artist', p_data ->> 'language', genre,
      (p_data ->> 'year')::smallint, (p_data ->> 'explicit')::boolean)
    returning id into saved;
  else
    update public.songs set title = p_data ->> 'title', artist = p_data ->> 'artist',
      language = p_data ->> 'language', genre_id = genre,
      release_year = (p_data ->> 'year')::smallint, is_explicit = (p_data ->> 'explicit')::boolean
    where id = p_song returning id into saved;
    if saved is null then return private.fail('NOT_FOUND'); end if;
  end if;
  perform private.audit(p_actor, case when p_song is null then 'song.create' else 'song.update' end,
    'song', saved, p_data);
  return private.success(private.admin_song_detail(saved));
end $$;

create function public.admin_set_song_status(p_actor uuid, p_song uuid, p_status text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  before text;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  select status into before from public.songs where id = p_song for update;
  if before is null then return private.fail('NOT_FOUND'); end if;
  if before <> p_status then
    begin
      update public.songs set status = p_status where id = p_song;
    exception when sqlstate 'KA001' then
      return private.fail('SONG_NOT_READY');
    end;
    perform private.audit(p_actor, case p_status when 'published' then 'song.publish' else 'song.archive' end,
      'song', p_song, jsonb_build_object('before', before));
  end if;
  return private.success(private.admin_song_detail(p_song));
end $$;

-------------------------------------------------------------------------- rights

create function private.rights_json(r public.rights_records)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', r.id, 'licensor', r.licensor, 'basis', r.basis, 'reference', r.reference,
    'territories', r.territories, 'covers', r.covers, 'validFrom', r.valid_from, 'validUntil', r.valid_until,
    'notes', r.notes, 'isCurrent', private.rights_are_current(r),
    'songs', (select count(distinct m.song_id) from public.media_sources m where m.rights_record_id = r.id))
$$;

create function public.admin_list_rights(p_actor uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  return private.success(jsonb_build_object('rights', (
    select coalesce(jsonb_agg(private.rights_json(r) order by r.created_at desc, r.id), '[]')
    from public.rights_records r)));
end $$;

create function public.admin_save_rights(p_actor uuid, p_rights uuid, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  r public.rights_records;
  before jsonb := (select to_jsonb(x) from public.rights_records x where x.id = p_rights);
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if p_rights is null then
    insert into public.rights_records (licensor, basis, reference, territories, covers, valid_from, valid_until, notes)
    values (p_data ->> 'licensor', p_data ->> 'basis', p_data ->> 'reference',
      array(select jsonb_array_elements_text(p_data -> 'territories')),
      array(select jsonb_array_elements_text(p_data -> 'covers')),
      (p_data ->> 'validFrom')::date, (p_data ->> 'validUntil')::date, p_data ->> 'notes')
    returning * into r;
  else
    update public.rights_records set licensor = p_data ->> 'licensor', basis = p_data ->> 'basis',
      reference = p_data ->> 'reference',
      territories = array(select jsonb_array_elements_text(p_data -> 'territories')),
      covers = array(select jsonb_array_elements_text(p_data -> 'covers')),
      valid_from = (p_data ->> 'validFrom')::date, valid_until = (p_data ->> 'validUntil')::date,
      notes = p_data ->> 'notes'
    where id = p_rights returning * into r;
    if r.id is null then return private.fail('NOT_FOUND'); end if;
  end if;
  -- The old values too, because permissions may have to be proven later.
  perform private.audit(p_actor, case when p_rights is null then 'rights.create' else 'rights.update' end,
    'rights', r.id, jsonb_build_object('before', before, 'after', p_data));
  return private.success(private.rights_json(r));
end $$;

------------------------------------------------------------------------- sources

create function private.song_of(p_source uuid)
returns uuid language sql stable set search_path = ''
as $$ select song_id from public.media_sources where id = p_source $$;

create function public.admin_add_source(p_actor uuid, p_song uuid, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  is_video boolean := p_data ->> 'videoId' is not null;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if not exists (select 1 from public.songs where id = p_song)
     or not exists (select 1 from public.rights_records where id = (p_data ->> 'rightsId')::uuid) then
    return private.fail('NOT_FOUND');
  end if;
  begin
    insert into public.media_sources (song_id, provider, mode, external_ref, rights_record_id, status, priority)
    values (p_song, case when is_video then 'youtube' else 'storage' end, p_data ->> 'mode', p_data ->> 'videoId',
      (p_data ->> 'rightsId')::uuid, case when is_video then 'ready' else 'draft' end,
      (select coalesce(max(priority) + 1, 0) from public.media_sources where song_id = p_song));
  exception when unique_violation then
    return private.fail('VIDEO_EXISTS');
  end;
  perform private.audit(p_actor, 'source.add', 'song', p_song, p_data);
  return private.success(private.admin_song_detail(p_song));
end $$;

create function public.admin_update_source(p_actor uuid, p_source uuid, p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  song uuid := private.song_of(p_source);
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  if song is null or (p_data ? 'rightsId'
     and not exists (select 1 from public.rights_records where id = (p_data ->> 'rightsId')::uuid)) then
    return private.fail('NOT_FOUND');
  end if;
  update public.media_sources set
    rights_record_id = coalesce((p_data ->> 'rightsId')::uuid, rights_record_id),
    status = case (p_data ->> 'enabled')::boolean when false then 'disabled'
      when true then case provider when 'youtube' then 'ready' else 'draft' end else status end
  where id = p_source;
  perform private.refresh_source(p_source);
  perform private.audit(p_actor, 'source.update', 'song', song, p_data || jsonb_build_object('source', p_source));
  return private.success(private.admin_song_detail(song));
end $$;

-- For previews and for reading lyrics. The player's own function serves rooms.
create function public.admin_get_source(p_actor uuid, p_source uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  answer jsonb;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  select jsonb_build_object('provider', m.provider, 'mode', m.mode, 'externalRef', m.external_ref,
    'durationMs', m.duration_ms,
    'assets', (select coalesce(jsonb_agg(jsonb_build_object(
        'kind', a.kind, 'bucket', a.bucket, 'path', a.path, 'mimeType', a.mime_type)), '[]')
      from public.media_assets a where a.media_source_id = m.id),
    'lyrics', (select jsonb_build_object('document', l.document, 'offsetMs', l.offset_ms)
      from public.lyrics_tracks l where l.media_source_id = m.id and m.mode = 'native'
      order by l.is_active desc, l.version desc limit 1))
  into answer from public.media_sources m where m.id = p_source;
  if answer is null then return private.fail('NOT_FOUND'); end if;
  return private.success(answer);
end $$;

------------------------------------------------------------------------- uploads

create table public.media_uploads (
  id uuid primary key default gen_random_uuid(),
  media_source_id uuid not null references public.media_sources on delete cascade,
  kind text not null,
  mime_type text not null,
  path text not null unique,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index media_uploads_source on public.media_uploads (media_source_id);
alter table public.media_uploads enable row level security;

create function public.admin_begin_upload(p_actor uuid, p_source uuid, p_kind text, p_mime text, p_extension text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  m public.media_sources;
  id uuid := gen_random_uuid();
  file text;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  select * into m from public.media_sources where media_sources.id = p_source;
  if m.id is null then return private.fail('NOT_FOUND'); end if;
  -- A video with its own lyrics needs no music file, and the other way round.
  if m.provider <> 'storage' or (p_kind = 'video') <> (m.mode = 'embedded_lyrics_video') then
    return private.fail('INVALID_INPUT');
  end if;
  file := p_source || '/' || id || '.' || p_extension;
  insert into public.media_uploads (id, media_source_id, kind, mime_type, path, created_by)
  values (id, p_source, p_kind, p_mime, file, p_actor);
  return private.success(jsonb_build_object('uploadId', id, 'path', file));
end $$;

create function public.admin_get_upload(p_actor uuid, p_upload uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  u public.media_uploads;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  select * into u from public.media_uploads where id = p_upload and completed_at is null;
  if u.id is null then return private.fail('NOT_FOUND'); end if;
  return private.success(jsonb_build_object('path', u.path, 'mimeType', u.mime_type));
end $$;

-- After the server has looked into the file. Answers with the file it replaces.
create function public.admin_finish_upload(p_actor uuid, p_upload uuid, p_bytes bigint, p_duration_ms int)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  u public.media_uploads;
  replaced text;
  song uuid;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  update public.media_uploads set completed_at = now()
  where id = p_upload and completed_at is null returning * into u;
  if u.id is null then return private.fail('NOT_FOUND'); end if;
  song := private.song_of(u.media_source_id);

  select path into replaced from public.media_assets
  where media_source_id = u.media_source_id and kind = u.kind;
  insert into public.media_assets (media_source_id, kind, path, mime_type, bytes)
  values (u.media_source_id, u.kind, u.path, u.mime_type, p_bytes)
  on conflict (media_source_id, kind) do update
    set path = excluded.path, mime_type = excluded.mime_type, bytes = excluded.bytes;
  -- Backgrounds repeat, so only the song itself says how long it is.
  if u.kind in ('video', 'instrumental') then
    update public.media_sources set duration_ms = p_duration_ms where id = u.media_source_id;
  end if;
  perform private.refresh_source(u.media_source_id);
  perform private.audit(p_actor, 'media.upload', 'song', song,
    jsonb_build_object('source', u.media_source_id, 'kind', u.kind, 'bytes', p_bytes));
  return private.success(jsonb_build_object('replaced', replaced, 'song', private.admin_song_detail(song)));
end $$;

-------------------------------------------------------------------------- lyrics

create function public.admin_add_lyrics(p_actor uuid, p_source uuid, p_format text, p_text text, p_document jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  song uuid := private.song_of(p_source);
  next_version int;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  -- Also makes two uploads at once wait for each other.
  perform 1 from public.media_sources where id = p_source and mode = 'native' for update;
  if not found then return private.fail('NOT_FOUND'); end if;
  select coalesce(max(version), 0) + 1 into next_version from public.lyrics_tracks where media_source_id = p_source;
  insert into public.lyrics_tracks (media_source_id, version, granularity, document, source_format, source_text)
  values (p_source, next_version, p_document ->> 'granularity', p_document, p_format, p_text);
  perform private.audit(p_actor, 'lyrics.add', 'song', song, jsonb_build_object('source', p_source, 'version', next_version));
  return private.success(private.admin_song_detail(song));
end $$;

create function public.admin_update_lyrics(p_actor uuid, p_track uuid, p_activate boolean, p_offset_ms int)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  t public.lyrics_tracks;
  song uuid;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  select * into t from public.lyrics_tracks where id = p_track;
  if t.id is null then return private.fail('NOT_FOUND'); end if;
  perform 1 from public.media_sources where id = t.media_source_id for update;
  if p_activate then
    update public.lyrics_tracks set is_active = false where media_source_id = t.media_source_id and is_active;
    update public.lyrics_tracks set is_active = true where id = p_track;
  end if;
  if p_offset_ms is not null then
    update public.lyrics_tracks set offset_ms = p_offset_ms where id = p_track;
  end if;
  perform private.refresh_source(t.media_source_id);
  song := private.song_of(t.media_source_id);
  perform private.audit(p_actor, case when p_activate then 'lyrics.activate' else 'lyrics.offset' end, 'song', song,
    jsonb_build_object('version', t.version, 'offsetMs', p_offset_ms));
  return private.success(private.admin_song_detail(song));
end $$;

------------------------------------------------------------------------- imports

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null,
  rows jsonb not null,
  created_songs int,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);
alter table public.import_jobs enable row level security;

create function private.find_song(p_title text, p_artist text)
returns uuid language sql stable set search_path = ''
as $$
  select id from public.songs
  where status <> 'linked' and title_key = private.search_key(p_title)
    and private.search_key(artist) = private.search_key(p_artist)
  order by created_at limit 1
$$;

-- Keeps the checked rows, and says which songs are here already. Changes no song.
create function public.admin_start_import(p_actor uuid, p_rows jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  job uuid;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  insert into public.import_jobs (created_by, rows) values (p_actor, p_rows) returning id into job;
  return private.success(jsonb_build_object('importId', job, 'existing', (
    select coalesce(jsonb_agg((v ->> 'row')::int order by (v ->> 'row')::int), '[]') from jsonb_array_elements(p_rows) v
    where private.find_song(v ->> 'title', v ->> 'artist') is not null
      or exists (select 1 from public.media_sources m join public.songs s on s.id = m.song_id
        where m.provider = 'youtube' and m.external_ref = v ->> 'videoId' and s.status <> 'linked'))));
end $$;

create function public.admin_commit_import(p_actor uuid, p_import uuid, p_publish boolean)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  job public.import_jobs;
  v jsonb;
  song uuid;
  known public.songs;
  created int := 0;
  published int := 0;
begin
  if not private.is_admin(p_actor) then return private.fail('ADMIN_ONLY'); end if;
  -- One import at a time, or two of them could add the same song.
  perform pg_advisory_xact_lock(hashtextextended('admin-import', 0));
  select * into job from public.import_jobs where id = p_import for update;
  if job.id is null then return private.fail('NOT_FOUND'); end if;
  if job.committed_at is not null then
    return private.success(jsonb_build_object('created', 0, 'published', 0));
  end if;

  for v in select value from jsonb_array_elements(job.rows) loop
    continue when private.find_song(v ->> 'title', v ->> 'artist') is not null;
    song := null;
    known := null;
    if v ->> 'videoId' is not null then
      select s.* into known from public.songs s join public.media_sources m on m.song_id = s.id
      where m.provider = 'youtube' and m.external_ref = v ->> 'videoId';
      continue when known.id is not null and known.status <> 'linked';
      -- A guest found this video before. Adopt it, with everybody's favourites.
      song := known.id;
      if song is null then
        song := (public.add_youtube_song(v ->> 'videoId', v ->> 'title', v ->> 'artist') #>> '{data,song,id}')::uuid;
      end if;
      update public.songs set title = v ->> 'title', artist = v ->> 'artist', language = v ->> 'language',
        genre_id = (select id from public.genres where slug = v ->> 'genre'),
        release_year = (v ->> 'year')::smallint, is_explicit = (v ->> 'explicit')::boolean
      where id = song;
      -- Through "published" it receives a short number, like every songbook song.
      if private.can_be_published(song) then
        update public.songs set status = 'published' where id = song;
        published := published + 1;
        if not p_publish then
          update public.songs set status = 'draft' where id = song;
          published := published - 1;
        end if;
      else
        update public.songs set status = 'draft' where id = song;
      end if;
    else
      insert into public.songs (title, artist, language, genre_id, release_year, is_explicit)
      values (v ->> 'title', v ->> 'artist', v ->> 'language',
        (select id from public.genres where slug = v ->> 'genre'), (v ->> 'year')::smallint, (v ->> 'explicit')::boolean)
      returning id into song;
    end if;
    perform private.audit(p_actor, 'song.import', 'song', song, jsonb_build_object('import', p_import, 'row', v -> 'row'));
    created := created + 1;
  end loop;
  update public.import_jobs set committed_at = now(), created_songs = created where id = p_import;
  perform private.audit(p_actor, 'import.commit', 'import', p_import,
    jsonb_build_object('created', created, 'published', published));
  return private.success(jsonb_build_object('created', created, 'published', published));
end $$;

grant execute on function
  public.admin_me, public.admin_list_songs, public.admin_get_song, public.admin_save_song,
  public.admin_set_song_status, public.admin_list_rights, public.admin_save_rights,
  public.admin_add_source, public.admin_update_source, public.admin_get_source,
  public.admin_begin_upload, public.admin_get_upload, public.admin_finish_upload,
  public.admin_add_lyrics, public.admin_update_lyrics,
  public.admin_start_import, public.admin_commit_import
to service_role;
