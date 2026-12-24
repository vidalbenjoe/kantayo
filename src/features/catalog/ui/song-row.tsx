"use client";

import type { ReactNode } from "react";
import type { Song } from "@/shared/contracts/catalog";
import { Sheet } from "@/shared/ui/sheet";
import {
  formatDuration,
  languageName,
  unknownLanguage,
} from "../domain/describe";
import { SaveSong } from "./favorites";

/** One song: a press shows more about it, and `action` stands beside it. */
export function SongRow({
  song,
  action,
  isFromLink = false,
}: {
  song: Song;
  action: ReactNode;
  /** Its number finds nothing, because it is not in the songbook. */
  isFromLink?: boolean;
}) {
  const facts = [
    ["Number", isFromLink ? null : String(song.number)],
    [
      "Language",
      song.language === unknownLanguage ? null : languageName(song.language),
    ],
    ["Genre", song.genre],
    ["Year", song.year ? String(song.year) : null],
    [
      "Length",
      song.durationMs === null ? null : formatDuration(song.durationMs),
    ],
    ["Plays from", song.isYouTube ? "YouTube" : null],
  ].filter(([, value]) => value);

  return (
    <div className="flex items-center rounded-pane border border-gabi-raised bg-gabi-surface pr-3">
      <Sheet
        trigger={
          <button
            type="button"
            className="flex min-h-18 min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-pane px-4 py-3 text-left hover:bg-gabi-raised"
          >
            {isFromLink ? null : (
              <span className="w-14 shrink-0 text-mangga tabular-nums">
                {song.number}
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-lg leading-snug font-semibold break-words">
                {song.title}
              </span>
              <span className="block truncate text-ulap">
                {song.isYouTube ? "YouTube · " : ""}
                {song.artist}
                {song.explicit ? " · Explicit" : ""}
              </span>
            </span>
          </button>
        }
        title={song.title}
        description={song.artist}
      >
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          {facts.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-ulap">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
          {song.explicit ? (
            <div className="contents">
              <dt className="text-ulap">Note</dt>
              <dd className="font-semibold">Explicit lyrics</dd>
            </div>
          ) : null}
        </dl>
        {action}
        <SaveSong song={song} />
      </Sheet>
      {action}
    </div>
  );
}
