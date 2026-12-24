"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { get } from "@/shared/client/api";
import type { AdminSong, AdminSongPage } from "@/shared/contracts/admin";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";
import { explain } from "./explain";
import { Choice, Problem } from "./fields";

export const statusNames: Record<AdminSong["status"], string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
  linked: "Found by guests",
};

export function SongList() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [cursor, setCursor] = useState("");
  const [page, setPage] = useState<AdminSongPage | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams();
    if (q.trim()) query.set("q", q.trim());
    if (status) query.set("status", status);
    if (cursor) query.set("cursor", cursor);
    const timer = setTimeout(() => {
      get<AdminSongPage>(`/admin/songs?${query}`).then(
        ({ data }) => {
          if (!current) return;
          setProblem("");
          setPage((before) =>
            cursor && before
              ? { ...data, songs: [...before.songs, ...data.songs] }
              : data,
          );
        },
        (error: unknown) => current && setProblem(explain(error)),
      );
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, status, cursor]);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl font-extrabold">Songs</h1>
        <Link
          href="/admin/songs/new"
          className="flex min-h-12 items-center rounded-pane bg-mangga px-5 font-semibold text-gabi hover:bg-mangga-hover"
        >
          Add a song
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          label="Search"
          maxLength={100}
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setCursor("");
          }}
        />
        <Choice
          label="Show"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setCursor("");
          }}
        >
          <option value="">The whole songbook</option>
          {Object.entries(statusNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Choice>
      </div>
      <Problem>{problem}</Problem>
      {page?.songs.length === 0 ? (
        <p className="text-ulap">No songs match.</p>
      ) : (
        <table className="w-full text-left">
          <caption className="sr-only">Songs</caption>
          <thead className="text-ulap">
            <tr className="border-b border-line">
              <th className="py-2 pr-4 font-semibold">Number</th>
              <th className="pr-4 font-semibold">Song</th>
              <th className="font-semibold">State</th>
            </tr>
          </thead>
          <tbody>
            {page?.songs.map((song) => (
              <tr key={song.id} className="border-b border-gabi-raised">
                <td className="pr-4 text-ulap tabular-nums">
                  {song.status === "linked" ? "" : song.number}
                </td>
                <td className="pr-4">
                  <Link
                    href={`/admin/songs/${song.id}`}
                    className="flex min-h-14 flex-col justify-center hover:underline"
                  >
                    <span className="font-semibold">{song.title}</span>
                    <span className="text-ulap">{song.artist}</span>
                  </Link>
                </td>
                <td>
                  <SongState song={song} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {page?.nextCursor ? (
        <Button variant="secondary" onClick={() => setCursor(page.nextCursor!)}>
          Show more songs
        </Button>
      ) : null}
    </>
  );
}

/** A published song without current rights is hidden, which is easy to miss. */
export function SongState({ song }: { song: AdminSong }) {
  const isHidden = song.status === "published" && !song.canPublish;
  return (
    <span
      className={cn(
        "font-semibold",
        isHidden
          ? "text-gumamela"
          : song.status === "published"
            ? "text-dagat"
            : "text-ulap",
      )}
    >
      {isHidden ? "Published, but hidden" : statusNames[song.status]}
    </span>
  );
}
