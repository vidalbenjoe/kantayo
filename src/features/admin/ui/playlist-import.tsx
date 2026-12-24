"use client";

import { useState } from "react";
import { playlistIdIn } from "@/features/catalog";
import { post } from "@/shared/client/api";
import type { ImportCheck, Playlist } from "@/shared/contracts/admin";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";
import { csvCell, guessSong } from "../domain/guess-song";
import { ConfirmImport } from "./confirm-import";
import { Choice, Problem } from "./fields";
import { useMe } from "./gate";
import { languages } from "./song-form";
import { useTask } from "./use-task";

type Row = {
  videoId: string;
  /** The name on YouTube, to compare with. */
  name: string;
  channel: string;
  title: string;
  artist: string;
  isWanted: boolean;
};

/** Brings in a whole YouTube playlist, after somebody has looked at every name. */
export function PlaylistImport() {
  const { genres } = useMe();
  const { busy, problem, run } = useTask();
  const [link, setLink] = useState("");
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [language, setLanguage] = useState("fil");
  const [genre, setGenre] = useState("");
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const playlistId = playlistIdIn(link);
  const wanted = rows.filter(({ isWanted }) => isWanted);

  /** What was checked is no longer what is on the screen. */
  function edit(change: (row: Row) => Row, videoId?: string) {
    setCheck(null);
    setRows((all) =>
      all.map((row) =>
        videoId === undefined || row.videoId === videoId ? change(row) : row,
      ),
    );
  }
  const swap = (row: Row) => ({ ...row, title: row.artist, artist: row.title });

  const read = () =>
    run(async () => {
      setCheck(null);
      setPlaylist(null);
      const { data } = await post<Playlist>("/admin/playlists", { playlistId });
      setPlaylist(data);
      setRows(
        data.videos.map(({ videoId, title, channel }) => ({
          videoId,
          name: title,
          channel,
          ...guessSong(title),
          isWanted: true,
        })),
      );
    });

  // Through the same checks as a spreadsheet, so there is one set of rules.
  const checkRows = () =>
    run(async () => {
      const lines = wanted.map(({ title, artist, videoId }) =>
        [title, artist, language, genre, `https://youtu.be/${videoId}`]
          .map(csvCell)
          .join(","),
      );
      const { data } = await post<ImportCheck>("/admin/imports", {
        csv: ["title,artist,language,genre,youtube", ...lines].join("\n"),
      });
      setCheck(data);
    });
  /** Row 1 of the file holds the names of the columns. */
  const rowOf = (row: number) => wanted[row - 2];
  const mistakes = (videoId: string) =>
    (check?.errors ?? [])
      .filter(({ row }) => rowOf(row)?.videoId === videoId)
      .map(({ message }) => message);

  return (
    <section
      aria-labelledby="playlist"
      className="flex flex-col gap-4 border-t border-gabi-raised pt-8"
    >
      <h2 id="playlist" className="font-display text-2xl font-bold">
        From a YouTube playlist
      </h2>
      <p className="max-w-prose text-ulap">
        Collect karaoke videos in a public or unlisted playlist on YouTube, then
        paste its link. At most 200 videos are read at a time.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <TextField
          label="Playlist link"
          className="min-w-64 flex-1"
          value={link}
          onChange={(event) => setLink(event.target.value)}
        />
        <Button disabled={busy || !playlistId} onClick={read}>
          Show the videos
        </Button>
      </div>
      {link && !playlistId ? (
        <p role="alert" className="text-gumamela">
          This link does not lead to a playlist that can be read.
        </p>
      ) : null}
      <Problem>{problem}</Problem>

      {playlist ? (
        <p role="status">
          {playlist.videos.length === 1
            ? "1 video"
            : `${playlist.videos.length} videos`}{" "}
          can play in Kantayo.
          {playlist.unplayable
            ? ` ${playlist.unplayable} cannot, and were left out.`
            : ""}
          {playlist.isCut
            ? " The playlist is longer. Put the rest in another one."
            : ""}
        </p>
      ) : null}
      {rows.length && playlist ? (
        <>
          <p className="max-w-prose">
            <span className="font-semibold">Check every title and artist.</span>{" "}
            They are guessed from the name of the video. Also make sure that
            each one is a karaoke video that you want in the songbook.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Choice
              label="Language of these songs"
              value={language}
              onChange={(event) => {
                setCheck(null);
                setLanguage(event.target.value);
              }}
            >
              {languages.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </Choice>
            <Choice
              label="Genre of these songs"
              value={genre}
              onChange={(event) => {
                setCheck(null);
                setGenre(event.target.value);
              }}
            >
              <option value="">None</option>
              {genres.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </Choice>
            <Button
              variant="secondary"
              className="self-end"
              onClick={() => edit(swap)}
            >
              Swap all titles and artists
            </Button>
          </div>
          <ul className="flex flex-col gap-3">
            {rows.map((row) => (
              <li
                key={row.videoId}
                className={cn(
                  "flex flex-col gap-3 rounded-pane border border-gabi-raised bg-gabi-surface p-4",
                  mistakes(row.videoId).length && "border-gumamela",
                )}
              >
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={row.isWanted}
                    onChange={(event) => {
                      const isWanted = event.target.checked;
                      edit((one) => ({ ...one, isWanted }), row.videoId);
                    }}
                    className="size-6 shrink-0 accent-mangga"
                  />
                  <span className="min-w-0 break-words">
                    <span className="sr-only">Add </span>
                    {row.name}{" "}
                    <span className="text-ulap">· {row.channel}</span>
                  </span>
                </label>
                {row.isWanted ? (
                  <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
                    <TextField
                      label="Title"
                      maxLength={200}
                      value={row.title}
                      onChange={(event) => {
                        const title = event.target.value;
                        edit((one) => ({ ...one, title }), row.videoId);
                      }}
                    />
                    <TextField
                      label="Artist"
                      maxLength={200}
                      value={row.artist}
                      onChange={(event) => {
                        const artist = event.target.value;
                        edit((one) => ({ ...one, artist }), row.videoId);
                      }}
                    />
                    <Button
                      variant="ghost"
                      aria-label={`Swap title and artist of ${row.name}`}
                      onClick={() => edit(swap, row.videoId)}
                    >
                      Swap
                    </Button>
                    <a
                      href={`https://www.youtube.com/watch?v=${row.videoId}`}
                      target="_blank"
                      rel="noopener"
                      aria-label={`Watch ${row.name}`}
                      className="flex min-h-12 items-center underline underline-offset-4"
                    >
                      Watch
                    </a>
                  </div>
                ) : null}
                {mistakes(row.videoId).map((message) => (
                  <p key={message} className="font-semibold text-gumamela">
                    {message.replace(
                      / as in row (\d+)\.$/,
                      (_, n: string) =>
                        ` as “${rowOf(Number(n))?.title ?? ""}” above.`,
                    )}
                  </p>
                ))}
              </li>
            ))}
          </ul>
          {check?.importId ? (
            <ConfirmImport
              key={check.importId}
              check={check}
              source="the playlist"
              describeRow={(row) => `“${rowOf(row)?.title ?? ""}”`}
            />
          ) : (
            <>
              <Button
                className="self-start"
                disabled={busy || wanted.length === 0}
                onClick={checkRows}
              >
                Check{" "}
                {wanted.length === 1 ? "1 song" : `${wanted.length} songs`}
              </Button>
              {check?.errors.length ? (
                <p role="alert" className="font-semibold text-gumamela">
                  Nothing was added yet. Correct the marked songs, or leave them
                  out, then check again.
                </p>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </section>
  );
}
