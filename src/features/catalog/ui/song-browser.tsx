"use client";

import { Search, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { maxQueryLength, type Song } from "@/shared/contracts/catalog";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { Sheet } from "@/shared/ui/sheet";
import {
  formatDuration,
  languageName,
  unknownLanguage,
} from "../domain/describe";
import { looksLikeYouTube } from "../domain/youtube-link";
import { useFilters, useSongs, type SongSearch } from "./use-songs";
import { BeyondTheSongbook, YouTubeResult } from "./youtube-result";

const everything: SongSearch = { q: "", genre: "", language: "" };

/** Links are longer than anything worth searching for. */
const maxPasteLength = 500;

/**
 * `action` adds something to every song, such as a button to reserve it. In a
 * room, the search box also takes YouTube links.
 */
export function SongBrowser({
  action,
  sessionId,
}: {
  action?: (song: Song) => ReactNode;
  sessionId?: string;
}) {
  const [search, setSearch] = useState(everything);
  const isLink = Boolean(sessionId) && looksLikeYouTube(search.q);
  const { songs, busy, problem, hasMore, loadMore, tryAgain } = useSongs({
    ...search,
    q: isLink ? "" : search.q.slice(0, maxQueryLength),
  });
  const filters = useFilters();
  const input = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLElement>(null);

  function change(part: Partial<SongSearch>) {
    setSearch((before) => ({ ...before, ...part }));
    // From halfway down the old list, show the new one from its beginning.
    if ((top.current?.getBoundingClientRect().top ?? 0) < 0) {
      top.current?.scrollIntoView();
    }
  }

  const isFiltered = Boolean(
    search.q.trim() || search.genre || search.language,
  );
  const nothing = !busy && !problem && songs.length === 0;

  return (
    <section ref={top} aria-label="Songbook" className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-6 flex flex-col gap-3 bg-gabi px-6 py-3">
        <div className="relative" role="search">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ulap"
          />
          <input
            ref={input}
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Search songs"
            placeholder={
              sessionId
                ? "Title, artist or YouTube link"
                : "Title, artist or number"
            }
            maxLength={sessionId ? maxPasteLength : maxQueryLength}
            value={search.q}
            onChange={(event) => change({ q: event.target.value })}
            onKeyDown={(event) => {
              // Puts the phone's keyboard away, so the songs can be seen.
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="min-h-14 w-full rounded-pane border border-line bg-gabi-surface pr-14 pl-12 text-lg placeholder:text-ulap"
          />
          {search.q ? (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Clear search"
              className="absolute top-1 right-1"
              onClick={() => {
                change({ q: "" });
                input.current?.focus();
              }}
            >
              <X aria-hidden />
            </Button>
          ) : null}
        </div>
        <div className="flex gap-3">
          <Filter
            label="Genre"
            all="All genres"
            value={search.genre}
            onChange={(genre) => change({ genre })}
            options={filters.genres.map(({ slug, name }) => [slug, name])}
          />
          <Filter
            label="Language"
            all="All languages"
            value={search.language}
            onChange={(language) => change({ language })}
            options={filters.languages.map((code) => [
              code,
              languageName(code),
            ])}
          />
        </div>
      </div>

      {isLink ? (
        <YouTubeResult sessionId={sessionId!} text={search.q}>
          {(song) => <SongRow song={song} action={action?.(song)} isFromLink />}
        </YouTubeResult>
      ) : (
        <>
          <p role="status" className="sr-only">
            {busy
              ? ""
              : nothing
                ? "No songs found"
                : `${songs.length}${hasMore ? " or more" : ""} songs`}
          </p>

          {nothing ? (
            <div className="flex flex-col items-start gap-4 py-6">
              <p className="font-display text-2xl font-bold">
                {isFiltered ? "Wala kaming nahanap." : "Wala pang kanta."}
              </p>
              <p className="text-ulap">
                {isFiltered
                  ? "Check the spelling, or try the artist or fewer filters."
                  : "The songbook is still empty."}
              </p>
              {isFiltered ? (
                <Button
                  variant="secondary"
                  onClick={() => setSearch(everything)}
                >
                  Show all songs
                </Button>
              ) : null}
            </div>
          ) : null}

          <ul
            aria-busy={busy}
            className={cn(
              "flex flex-col gap-2 transition-opacity",
              busy && songs.length > 0 && "opacity-75",
            )}
          >
            {songs.map((song) => (
              <li key={song.id}>
                <SongRow song={song} action={action?.(song)} />
              </li>
            ))}
            {busy && songs.length === 0
              ? [0, 1, 2, 3, 4].map((pane) => (
                  <li
                    key={pane}
                    aria-hidden
                    className="h-18 rounded-pane border border-gabi-raised bg-gabi-surface"
                  />
                ))
              : null}
          </ul>

          {problem ? (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="font-semibold text-gumamela">{problem}</p>
              <Button variant="secondary" onClick={tryAgain}>
                Try again
              </Button>
            </div>
          ) : hasMore ? (
            <Button variant="secondary" disabled={busy} onClick={loadMore}>
              Show more songs
            </Button>
          ) : null}
          {/* Stays while the songbook loads, or its results would be lost. */}
          {sessionId ? (
            <BeyondTheSongbook
              sessionId={sessionId}
              query={search.q.slice(0, maxQueryLength)}
              canSearch={filters.canSearchYouTube}
            >
              {(song) => (
                <SongRow song={song} action={action?.(song)} isFromLink />
              )}
            </BeyondTheSongbook>
          ) : null}
        </>
      )}
    </section>
  );
}

function Filter({
  label,
  all,
  value,
  onChange,
  options,
}: {
  label: string;
  all: string;
  value: string;
  onChange: (value: string) => void;
  options: string[][];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        "min-h-12 min-w-0 flex-1 rounded-pane border bg-gabi-surface px-3",
        value ? "border-mangga" : "border-line",
      )}
    >
      <option value="">{all}</option>
      {options.map(([option, name]) => (
        <option key={option} value={option}>
          {name}
        </option>
      ))}
    </select>
  );
}

function SongRow({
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
      </Sheet>
      {action}
    </div>
  );
}
