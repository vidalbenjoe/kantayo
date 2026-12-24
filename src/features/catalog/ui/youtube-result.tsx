"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ApiProblem, post } from "@/shared/client/api";
import type { Song } from "@/shared/contracts/catalog";
import { Button } from "@/shared/ui/button";
import { youtubeVideoId } from "../domain/youtube-link";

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
          problem:
            error instanceof ApiProblem
              ? error.message
              : "Something went wrong. Please try again.",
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

/** Opens YouTube with the same words. The way back is a copied link. */
export function YouTubeHint({ query }: { query: string }) {
  const words = `${query.trim()} karaoke`.trim();
  return (
    <div className="flex flex-col items-start gap-3 rounded-pane border border-gabi-raised p-4">
      <p>
        <span className="font-semibold">Not in the songbook?</span> Find a
        karaoke video on YouTube, copy its link, and paste it in the search box
        above.
      </p>
      <a
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`}
        target="_blank"
        rel="noopener"
        className="inline-flex min-h-12 items-center font-semibold text-mangga underline underline-offset-4"
      >
        Look on YouTube
      </a>
      <YouTubeTerms />
    </div>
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
