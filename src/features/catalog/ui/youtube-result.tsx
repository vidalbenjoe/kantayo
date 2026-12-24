"use client";

import { useEffect, useState, type ReactNode } from "react";
import { post } from "@/shared/client/api";
import type { Song } from "@/shared/contracts/catalog";
import { Button } from "@/shared/ui/button";
import { youtubeVideoId } from "../domain/youtube-link";
import { explain } from "./use-songs";

/** The song behind a pasted YouTube link, ready to reserve. */
export function YouTubeResult({
  sessionId,
  text,
  children,
}: {
  sessionId: string;
  text: string;
  children: (song: Song) => ReactNode;
}) {
  const videoId = youtubeVideoId(text);
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<{
    videoId: string;
    song?: Song;
    problem?: string;
  } | null>(null);

  useEffect(() => {
    if (!videoId) return;
    let current = true;
    post<Song>(`/sessions/${sessionId}/youtube-songs`, { videoId }).then(
      ({ data }) => current && setFound({ videoId, song: data }),
      (error: unknown) =>
        current &&
        setFound({
          videoId,
          problem: explain(error),
        }),
    );
    return () => {
      current = false;
    };
  }, [sessionId, videoId, attempt]);

  if (!videoId) {
    return (
      <p role="alert" className="text-ulap">
        This YouTube link does not lead to a video. Open the video itself, then
        use Share and Copy link.
      </p>
    );
  }
  const answer = found?.videoId === videoId ? found : null;
  return (
    <div className="flex flex-col gap-3" aria-busy={!answer}>
      {answer?.song ? (
        children(answer.song)
      ) : answer?.problem ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="font-semibold text-gumamela">{answer.problem}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setFound(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <p role="status" className="text-ulap">
          Looking up the video…
        </p>
      )}
      <YouTubeTerms />
    </div>
  );
}

/** For songs that the songbook does not have. */
export function BeyondTheSongbook({
  sessionId,
  query,
  canSearch,
  children,
}: {
  sessionId: string;
  query: string;
  canSearch: boolean;
  children: (song: Song) => ReactNode;
}) {
  const words = query.trim();
  const [answer, setAnswer] = useState<{
    words: string;
    songs?: Song[];
    problem?: string;
  } | null>(null);
  // Results of an earlier search would only confuse.
  const current = answer?.words === words ? answer : null;
  const busy = current !== null && !current.songs && !current.problem;

  async function search() {
    setAnswer({ words });
    let result: { songs: Song[] } | { problem: string };
    try {
      const { data } = await post<{ songs: Song[] }>(
        `/sessions/${sessionId}/youtube-search`,
        { q: words },
      );
      result = { songs: data.songs };
    } catch (error) {
      result = { problem: explain(error) };
    }
    // Somebody may have typed something else in the meantime.
    setAnswer((now) => (now?.words === words ? { words, ...result } : now));
  }

  return (
    <section
      aria-label="YouTube"
      className="flex flex-col items-start gap-3 rounded-pane border border-gabi-raised p-4"
    >
      <p>
        <span className="font-semibold">Not in the songbook?</span>{" "}
        {canSearch
          ? words
            ? "Look for it on YouTube."
            : "Type a title above, then look for it on YouTube."
          : "Find a karaoke video on YouTube, copy its link, and paste it in the search box above."}
      </p>
      {canSearch && words && !current?.songs ? (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void search()}
        >
          {busy ? "Searching…" : "Search YouTube"}
        </Button>
      ) : null}
      {current?.problem ? (
        <p role="alert" className="font-semibold text-gumamela">
          {current.problem}
        </p>
      ) : null}
      {current?.songs ? (
        <>
          <p role="status">
            {current.songs.length
              ? `${current.songs.length} from YouTube`
              : "YouTube has no karaoke video for this."}
          </p>
          <ul className="flex w-full flex-col gap-2">
            {current.songs.map((song) => (
              <li key={song.id}>{children(song)}</li>
            ))}
          </ul>
        </>
      ) : null}
      {canSearch && !current?.problem ? null : (
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${words} karaoke`.trim())}`}
          target="_blank"
          rel="noopener"
          className="inline-flex min-h-12 items-center font-semibold text-mangga underline underline-offset-4"
        >
          Look on YouTube
        </a>
      )}
      <YouTubeTerms />
    </section>
  );
}

// YouTube requires both links wherever an app offers its videos.
function YouTubeTerms() {
  const link = "underline underline-offset-2";
  return (
    <p className="text-sm text-ulap">
      YouTube videos play under the{" "}
      <a
        className={link}
        href="https://www.youtube.com/t/terms"
        target="_blank"
        rel="noopener"
      >
        YouTube Terms of Service
      </a>{" "}
      and the{" "}
      <a
        className={link}
        href="https://policies.google.com/privacy"
        target="_blank"
        rel="noopener"
      >
        Google Privacy Policy
      </a>
      .
    </p>
  );
}
