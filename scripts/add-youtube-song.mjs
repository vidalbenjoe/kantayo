// Puts a YouTube karaoke video in the local songbook, until the admin screens
// of Phase 9 can. Choose videos yourself: see ADR-0016.
import { spawnSync } from "node:child_process";

const [link = "", title, artist, language = "fil", genre = ""] =
  process.argv.slice(2);
const video =
  /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})(?![\w-])/.exec(
    link,
  )?.[1];
if (!video || !title || !artist) {
  console.error(
    'Usage: pnpm youtube:add "<YouTube link>" "<title>" "<artist>" [language, such as fil or en] [genre, such as opm-pop]',
  );
  process.exit(1);
}

const page = encodeURIComponent(`https://www.youtube.com/watch?v=${video}`);
const answer = await fetch(
  `https://www.youtube.com/oembed?format=json&url=${page}`,
);
if (!answer.ok) {
  console.error("YouTube does not let this video play in other apps.");
  process.exit(1);
}
console.log(`Found on YouTube: ${(await answer.json()).title}`);

const quoted = (text) => `'${text.replaceAll("'", "''")}'`;
const sql = `
select public.add_youtube_song(${quoted(video)}, ${quoted(title)}, ${quoted(artist)});
update public.songs set status = 'published', title = ${quoted(title)}, artist = ${quoted(artist)},
  language = ${quoted(language)}, genre_id = (select id from public.genres where slug = ${quoted(genre)})
where id = (select song_id from public.media_sources where provider = 'youtube' and external_ref = ${quoted(video)})
returning song_number;`;
const { status, stdout, stderr } = spawnSync(
  "docker",
  [
    ...["exec", "-i", "supabase_db_kantayo", "psql", "-U", "postgres"],
    ...["-qAt", "-1", "-v", "ON_ERROR_STOP=1"],
  ],
  { input: sql, encoding: "utf8" },
);
if (status !== 0) {
  console.error(stderr || "The local database is not running: pnpm db:start");
  process.exit(1);
}
console.log(`In the songbook as number ${stdout.trim().split("\n").pop()}`);
