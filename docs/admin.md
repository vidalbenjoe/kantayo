# Admin Song Library

Status: Built 2026-12-24. The song library is Phase 9; reports, open rooms, settings and clean-up are Phase 11.

The admin pages are at `/admin`. Staff use them to add songs, upload files, record permissions and publish, without a developer.

## 1. Getting in

An admin needs three things, checked on the server for **every** request:

| Step | What | Checked by |
| --- | --- | --- |
| 1 | An account with email and password | Supabase Auth |
| 2 | A code from an authenticator app | `aal2` in the verified token |
| 3 | A row in `app_admins` | Every `admin_*` database function |

- Admins sign in with a cookie of their own, `kantayo-admin`. It never touches the identity that the same browser has in a room.
- Editors look after songs and may read reports. Ending rooms and changing settings is for `admin` only.
- Anyone can make an account with the sign-in service. Without a row in `app_admins` it opens nothing.

### The first admin

```bash
pnpm admin:add you@example.com
```

It asks for a password of at least 12 characters, for the **local** database. The first sign-in shows a QR code for the authenticator app. When a phone is lost:

```bash
pnpm admin:add you@example.com --reset-second-step
```

Hosted projects: create the user in the Supabase dashboard, then insert the row into `app_admins` there. Phase 12 adds this to the runbook, and must also switch on the second step for authenticator apps and the password length in the hosted project's settings.

## 2. From draft to songbook

```mermaid
stateDiagram-v2
    [*] --> draft: add or import
    [*] --> linked: a guest finds a YouTube video
    draft --> published: publish
    linked --> published: publish
    published --> archived: take out
    draft --> archived: archive
    archived --> published: publish
```

A song can be published only with a **playable source** whose **rights are valid today**. A database trigger checks this, so no code can go around it.

| Source | Needs |
| --- | --- |
| YouTube video | A link, and a permission of the kind "YouTube embedding" |
| Video with lyrics in the picture | One MP4 or WebM file |
| Music with our own lyrics | MP3 or WebM music, and a chosen lyrics version. A background is optional |

When a permission ends, its songs disappear from the songbook by themselves. The list then says "Published, but hidden".

## 3. Uploads

```mermaid
sequenceDiagram
    participant B as Admin's browser
    participant K as Kantayo
    participant S as Storage
    B->>K: kind, type and size
    K-->>B: address for this one file
    B->>S: the file
    B->>K: done, and the length of the song
    K->>S: read the first 4 KB
    Note over K: Is it really what it claims?
    K-->>B: saved, or refused and deleted
```

- At most 50 MB per file. The file itself never passes through our server.
- The type is judged by the content, not by the name.
- A new file replaces the old one, which is then deleted.
- The browser reads the length of the song. It is not checked again.

**Lyrics** are read by the real reader, which lists problems by line. Every upload is a new version, and nothing changes on TVs until someone presses "Use these lyrics". The preview is the TV page itself in a frame.

## 4. Import

A CSV file with the columns `title`, `artist` and `language`, and optionally `genre`, `year`, `explicit` and `youtube`. At most 1,000 songs.

1. Every row is checked. If anything is wrong, all mistakes are listed and nothing can be imported.
2. Otherwise the page says how many songs are new, and which are here already.
3. After confirming, all new songs are added in one step, or none.

Songs count as the same when title and artist match, ignoring accents, capitals and punctuation, or when they use the same YouTube video. So importing a file twice adds nothing. Kantayo does not check whether YouTube still allows each video to play.

### From a YouTube playlist

An admin can also paste the link of a public or unlisted playlist. Kantayo lists up to 200 of its videos that may play in other apps, and guesses each title and artist from the video's name. The admin corrects them, leaves some out, and picks one language and genre for all. The rest is the import above, with the same checks.

- Reading a playlist needs `YOUTUBE_API_KEY`. It uses Google's general allowance of 10,000 units a day, about 8 units for 200 videos, and none of the 100 searches.
- YouTube's own mixes and private playlists cannot be read.
- Nobody but the admin can tell whether a video is really karaoke.
- These songs come from YouTube, so [ADR-0016](decisions/0016-youtube-in-free-beta.md) applies: free beta only.

## 5. The audit log

Every change writes a row to `audit_log`: who, what, when, and the values. For permissions also the old values. Rows cannot be changed or deleted. The song page shows the last ten changes. There is no page for the whole log yet; it can be read in the database.

## 6. Reports

One database function, `private.report_rows`, decides what counts, so all numbers agree. A database test compares the totals, the days, the songs, the history and the export with the same rows.

| Term | Meaning |
| --- | --- |
| Started | Every song that began and is over, also failed ones |
| Sung to the end | The TV reported the end |
| Most sung | Ordered by songs that started and did not fail |
| A day | From midnight to midnight in the Philippines, by the time the song started |
| Minutes | What the TV reported. Zero when it was switched off in the middle |

Reports never contain names of singers. The file for licensors has one row per song and permission. **Its columns are our own proposal: no licensor has seen it.** Cells that a spreadsheet would run as a formula are made harmless, because titles come from strangers.

## 7. Open rooms

The page shows how many people and songs are in each room, what plays, and whether its TV is connected. It shows no PIN, no names of people, and not the room's name, which may be a family's. An admin can end a room. All its devices are told at once.

## 8. Settings

| Setting | Effect |
| --- | --- |
| Allow new rooms | Off refuses new rooms with a friendly message. Open rooms go on |
| Songs per guest, same song twice | Rules that new rooms start with. Hosts may change their own |
| Songs from YouTube | Off hides them everywhere at once ([ADR-0016](decisions/0016-youtube-in-free-beta.md)) |

Changes apply at once and are written to the audit log with the old value.

## 9. Clean-up

Two jobs run inside the database. The rules are in [database-design.md](database-design.md#7-retention).

- Every 10 minutes: ends rooms that were left, and empties short-lived logs.
- Every night at 4:15 in the Philippines: the 30 and 60 day rules. The settings page shows what the last run removed. If the database is off at that time, the next night catches up.

## 10. Limits

| Limit | Effect |
| --- | --- |
| Uploads that were never finished stay in storage for a day | The next upload after that removes them |
| No undo for a replaced file | Keep the originals |
| Two people editing one song: the last one to save wins | The audit log shows both |
| Lyrics times cannot be edited here | Correct the file and upload it again, or shift the whole song |
