"use client";

import { Heart } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { get, send } from "@/shared/client/api";
import type { MySongs, Song } from "@/shared/contracts/catalog";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { explain } from "./use-songs";

type Favorites = {
  /** Null until they have arrived. */
  songs: Song[] | null;
  problem: string;
  save: (song: Song, saved: boolean) => Promise<string>;
  reload: () => void;
};
const FavoritesContext = createContext<Favorites | null>(null);
export const useFavorites = () => useContext(FavoritesContext);

/** Keeps one list, so that a song saved in one place shows it everywhere. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    get<MySongs>("/me/favorites").then(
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

  /** Shows the change at once. Returns what went wrong, or nothing. */
  const save = useCallback(async (song: Song, saved: boolean) => {
    const put = (add: boolean) =>
      setSongs((before) => {
        const others = (before ?? []).filter(({ id }) => id !== song.id);
        return add ? [song, ...others] : others;
      });
    put(saved);
    try {
      await send(saved ? "PUT" : "DELETE", `/me/favorites/${song.id}`);
      return "";
    } catch (error) {
      put(!saved);
      return explain(error);
    }
  }, []);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return (
    <FavoritesContext value={{ songs, problem, save, reload }}>
      {children}
    </FavoritesContext>
  );
}

/** Only where favourites are kept, and once we know them. */
export function SaveSong({ song }: { song: Song }) {
  const favorites = useFavorites();
  const [problem, setProblem] = useState("");
  if (!favorites?.songs) return null;
  const saved = favorites.songs.some(({ id }) => id === song.id);
  return (
    <>
      <Button
        variant="secondary"
        aria-pressed={saved}
        onClick={async () => setProblem(await favorites.save(song, !saved))}
      >
        <Heart
          aria-hidden
          className={cn(saved && "fill-gumamela text-gumamela")}
        />
        {saved ? "Saved to favourites" : "Save to favourites"}
      </Button>
      {problem ? (
        <p role="alert" className="font-semibold text-gumamela">
          {problem}
        </p>
      ) : null}
    </>
  );
}
