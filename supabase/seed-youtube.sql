-- One YouTube video for local use: YouTube's own demonstration of its player.
-- Add karaoke videos with `pnpm youtube:add`.
select public.add_youtube_song('M7lc1UVf-VE', 'YouTube Player Demo', 'YouTube Developers');
update public.songs set status = 'published', language = 'en' where title = 'YouTube Player Demo';
