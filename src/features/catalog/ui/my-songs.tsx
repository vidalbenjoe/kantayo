"use client";

import { useEffect, useState, type ReactNode } from "react";
import { get } from "@/shared/client/api";
import type { MySongs as Answer, Song } from "@/shared/contracts/catalog";
import { Button } from "@/shared/ui/button";
import { useFavorites } from "./favorites";
import { SongRow } from "./song-row";
import { explain } from "./use-songs";

type Action = (song: Song) => ReactNode;

/** Songs this device has saved, and those it sang before. */
export function MySongs({ action }: { action?: Action }) {
  const favorites = useFavorites();
  const shown = useKept(favorites?.songs ?? null);
  const recent = useRecentSongs();
  return (
    <>
      <List
        title="Favourites"
        songs={shown}
        problem={favorites?.problem ?? ""}
        tryAgain={() => favorites?.reload()}
        empty="Nothing saved yet. Press a song's name, then Save to favourites."
        note="Saved on this phone only. They are lost when you clear your browser."
        action={action}
      />
      <List
        title="Recently sung"
        songs={recent.songs}
        problem={recent.problem}
        tryAgain={recent.reload}
        empty="Songs you have sung will wait here for next time."
        action={action}
      />
    </>
  );
}

/**
 * A song that is no longer saved stays until the tab is left. Otherwise its
 * sheet would vanish on the press, and a slip could not be undone.
 */
function useKept(saved: Song[] | null) {
  const [kept, setKept] = useState(saved);
  const added = saved?.filter(
    (song) => !kept?.some(({ id }) => id === song.id),
  );
  if (saved && (!kept || added?.length)) {
    setKept([...(added ?? []), ...(kept ?? [])]);
  }
  return kept;
}

/** Asked for every time the tab opens, as there may be a new one. */
function useRecentSongs() {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    get<Answer>("/me/recent").then(
      ({ data }) => {
        if (!current) return;
        setSongs(data.songs);
        setProblem("");
      },
      (error: unknown) => current && setProblem(explain(error)),
    );
    return () => {
      current = false;
    };
  }, [attempt]);
  return { songs, problem, reload: () => setAttempt((n) => n + 1) };
}

function List({
  title,
  songs,
  problem,
  tryAgain,
  empty,
  note,
  action,
}: {
  title: string;
  songs: Song[] | null;
  problem: string;
  tryAgain: () => void;
  empty: string;
  note?: string;
  action?: Action;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {songs === null && problem ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-semibold text-gumamela">{problem}</p>
          <Button variant="secondary" onClick={tryAgain}>
            Try again
          </Button>
        </div>
      ) : songs === null ? (
        <div
          aria-hidden
          className="h-18 rounded-pane border border-gabi-raised bg-gabi-surface"
        />
      ) : songs.length === 0 ? (
        <p className="text-ulap">{empty}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {songs.map((song) => (
              <li key={song.id}>
                <SongRow
                  song={song}
                  action={action?.(song)}
                  // These came from a search, and have no number to remember.
                  isFromLink={song.number > 100_000_000}
                />
              </li>
            ))}
          </ul>
          {note ? <p className="text-sm text-ulap">{note}</p> : null}
        </>
      )}
    </section>
  );
}
