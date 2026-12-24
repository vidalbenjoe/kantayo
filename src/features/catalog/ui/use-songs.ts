"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiProblem, get } from "@/shared/client/api";
import type {
  CatalogFilters,
  Song,
  SongPage,
} from "@/shared/contracts/catalog";

export type SongSearch = { q: string; genre: string; language: string };

type SongList = {
  /** The search these songs belong to, which may not be the current one yet. */
  search: string;
  songs: Song[];
  nextCursor: string | null;
  busy: boolean;
  problem: string;
};

const typingPauseMs = 200;

function address({ q, genre, language }: SongSearch) {
  const query = new URLSearchParams();
  if (q.trim()) query.set("q", q.trim());
  if (genre) query.set("genre", genre);
  if (language) query.set("language", language);
  return `/songs?${query}`;
}

export const explain = (error: unknown) =>
  error instanceof ApiProblem
    ? error.message
    : "Something went wrong. Please try again.";

/**
 * The songs for a search. While someone types, the earlier songs stay until the
 * new ones arrive, and answers that come back late are ignored.
 */
export function useSongs(wanted: SongSearch) {
  const search = address(wanted);
  const [list, setList] = useState<SongList>({
    search: "",
    songs: [],
    nextCursor: null,
    busy: true,
    problem: "",
  });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  /** Fetches, and shows the result unless something newer was asked for. */
  const load = useCallback(
    async (
      path: string,
      show: (page: SongPage, before: SongList) => Partial<SongList>,
    ) => {
      const mine = ++latest.current;
      setList((before) => ({ ...before, busy: true, problem: "" }));
      let result: (before: SongList) => Partial<SongList>;
      try {
        const { data } = await get<SongPage>(path);
        result = (before) => show(data, before);
      } catch (error) {
        result = () => ({ problem: explain(error) });
      }
      if (mine === latest.current) {
        setList((before) => ({ ...before, busy: false, ...result(before) }));
      }
    },
    [],
  );

  useEffect(() => {
    // Whatever is still on its way belongs to an earlier search.
    latest.current++;
    const timer = setTimeout(
      () => void load(search, (page) => ({ ...page, search })),
      typingPauseMs,
    );
    return () => clearTimeout(timer);
  }, [search, attempt, load]);

  // More of a list only makes sense while it is the list that is wanted.
  const cursor = list.search === search ? list.nextCursor : null;
  const loadMore = useCallback(() => {
    if (!cursor) return;
    void load(`${search}&cursor=${cursor}`, (page, before) => ({
      nextCursor: page.nextCursor,
      songs: [...before.songs, ...page.songs],
    }));
  }, [search, cursor, load]);

  const tryAgain = cursor ? loadMore : () => setAttempt((n) => n + 1);
  const { songs, busy, problem } = list;
  return { songs, busy, problem, hasMore: cursor !== null, loadMore, tryAgain };
}

/** Genres and languages that have songs. Without them, search still works. */
export function useFilters() {
  const [filters, setFilters] = useState<CatalogFilters>({
    genres: [],
    languages: [],
    canSearchYouTube: false,
  });
  useEffect(() => {
    let current = true;
    get<CatalogFilters>("/catalog/filters").then(
      ({ data }) => current && setFilters(data),
      () => {},
    );
    return () => {
      current = false;
    };
  }, []);
  return filters;
}
