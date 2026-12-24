"use client";

import { useEffect, useRef, useState } from "react";
import { useOpenRoom } from "@/features/sessions";
import { serverNow } from "@/shared/client/api";
import type { PlaybackState } from "@/shared/contracts/queue";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { currentPosition } from "../domain/position";

/** How long the TV may take to do what the host asked before we say so. */
const patienceMs = 5000;

/** The song being sung, with the host's remote control. */
export function NowPlaying() {
  const { snapshot, act } = useOpenRoom();
  const { playback, me } = snapshot;
  const isHost = me.role === "host";
  const { item, problem, stalled } = playback;

  const advance = (reason: "skipped" | "resume") =>
    act("POST", "/playback/advance", {
      reason,
      expectedPlaybackId: playback.playbackId,
    });

  return (
    <div className="flex flex-col gap-6 pt-4 empty:hidden">
      {problem ? (
        <Card className="flex flex-col items-start gap-3 border-gumamela">
          <p>
            <span className="font-semibold">“{problem.title}”</span>{" "}
            {problem.reason === "unavailable"
              ? "is no longer available, so we skipped it."
              : "could not be played."}
          </p>
          {stalled ? (
            <>
              <p className="text-ulap">
                Several songs failed in a row. Check the TV&apos;s connection.
                {isHost ? "" : " The host can then try again."}
              </p>
              {isHost ? (
                <Button onClick={() => advance("resume")}>Try again</Button>
              ) : null}
            </>
          ) : null}
        </Card>
      ) : null}

      {item ? (
        <section aria-labelledby="now-title" className="flex flex-col gap-3">
          <h2 id="now-title" className="font-display text-2xl font-bold">
            Now singing
          </h2>
          <Card lit className="flex flex-col gap-4">
            <div>
              <p className="text-lg leading-snug font-semibold break-words">
                {item.song.title}
              </p>
              <p className="truncate text-ulap">
                {item.memberId === me.memberId
                  ? `${item.singerName} · You`
                  : item.singerName}
              </p>
            </div>
            <Progress key={playback.playbackId} playback={playback} />
            {isHost ? (
              <Controls
                playback={playback}
                onSkip={() => advance("skipped")}
                singer={item.singerName}
                title={item.song.title}
              />
            ) : null}
          </Card>
        </section>
      ) : null}
    </div>
  );
}

function Progress({ playback }: { playback: PlaybackState }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(timer);
  }, []);
  const position = currentPosition(playback, now);
  const share = playback.durationMs ? position / playback.durationMs : 0;

  return (
    <div className="flex flex-col gap-2">
      {/* The length of a YouTube video is not known. */}
      {playback.durationMs ? (
        <div
          role="progressbar"
          aria-label="Song progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(share * 100)}
          className="h-2 overflow-hidden rounded-pane bg-gabi"
        >
          <div
            className="h-full origin-left bg-mangga"
            style={{ transform: `scaleX(${share})` }}
          />
        </div>
      ) : null}
      <TvStatus playback={playback} />
    </div>
  );
}

const statusTexts: Record<PlaybackState["reportedStatus"], string> = {
  loading: "Getting ready",
  playing: "Playing",
  paused: "Paused",
  buffering: "The TV is waiting for the video",
  blocked: "Press the button on the TV to start the sound",
};

/** What the TV really does, which may lag behind what the host asked for. */
function TvStatus({ playback }: { playback: PlaybackState }) {
  const { desiredStatus, reportedStatus, playerOnline } = playback;
  const settled =
    (desiredStatus === "paused") === (reportedStatus === "paused") ||
    ["loading", "blocked", "buffering"].includes(reportedStatus);
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (settled) return;
    const timer = setTimeout(() => setLate(true), patienceMs);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [settled]);

  const silent = !playerOnline || late;
  return (
    <p
      role="status"
      className={cn("text-sm", silent ? "text-gumamela" : "text-ulap")}
    >
      {silent
        ? "The TV is not responding"
        : settled
          ? statusTexts[reportedStatus]
          : desiredStatus === "paused"
            ? "Pausing…"
            : "Continuing…"}
    </p>
  );
}

function Controls({
  playback,
  onSkip,
  singer,
  title,
}: {
  playback: PlaybackState;
  onSkip: () => Promise<boolean>;
  singer: string;
  title: string;
}) {
  const { act } = useOpenRoom();
  const [busy, setBusy] = useState(false);
  const { playbackId, desiredStatus } = playback;

  async function control(action: "play" | "pause" | "restart") {
    setBusy(true);
    await act("POST", "/playback/control", { action, playbackId });
    setBusy(false);
  }
  const isPaused = desiredStatus === "paused";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Button
          className="px-2"
          disabled={busy}
          onClick={() => control(isPaused ? "play" : "pause")}
        >
          {isPaused ? "Play" : "Pause"}
        </Button>
        <Button
          variant="secondary"
          className="px-2"
          disabled={busy}
          onClick={() => control("restart")}
        >
          Restart
        </Button>
        <Sheet
          trigger={
            <Button variant="secondary" className="px-2">
              Skip
            </Button>
          }
          title="Skip this song?"
          description={`${singer} is singing “${title}”. This cannot be undone.`}
        >
          {(close) => (
            <Button
              variant="danger"
              onClick={async () => {
                await onSkip();
                close();
              }}
            >
              Skip the song
            </Button>
          )}
        </Sheet>
      </div>
      <Volume playback={playback} />
    </div>
  );
}

function Volume({ playback }: { playback: PlaybackState }) {
  const { act } = useOpenRoom();
  // While a finger is on the slider, the slider is right and the room is late.
  const [dragged, setDragged] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { muted } = playback;

  function change(volume: number) {
    setDragged(volume);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await act("POST", "/playback/control", { action: "setVolume", volume });
      setDragged(null);
    }, 250);
  }

  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={100}
        step={5}
        value={dragged ?? playback.volume}
        onChange={(event) => change(Number(event.target.value))}
        className="h-12 min-w-0 flex-1 cursor-pointer accent-mangga"
      />
      <Button
        variant="ghost"
        aria-pressed={muted}
        onClick={() =>
          act("POST", "/playback/control", {
            action: muted ? "unmute" : "mute",
          })
        }
      >
        {muted ? "Unmute" : "Mute"}
      </Button>
    </div>
  );
}
