"use client";

import { useState } from "react";
import { useOpenRoom } from "@/features/sessions";
import type { QueueItem } from "@/shared/contracts/queue";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { neighbourFor } from "../domain/place";

export function QueuePanel() {
  const { snapshot, act } = useOpenRoom();
  const { queue, playback, me, session } = snapshot;
  const isHost = me.role === "host";
  const mine = queue.filter((item) => item.memberId === me.memberId).length;

  const advance = (reason: "skipped" | "resume") =>
    act("POST", "/playback/advance", {
      reason,
      expectedPlaybackId: playback.playbackId,
    });

  return (
    <div className="flex flex-col gap-6 pt-4">
      {playback.problem ? (
        <Card className="flex flex-col items-start gap-3 border-gumamela">
          <p>
            <span className="font-semibold">“{playback.problem.title}”</span>{" "}
            {playback.problem.reason === "unavailable"
              ? "is no longer available, so we skipped it."
              : "could not be played."}
          </p>
          {playback.stalled ? (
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

      {playback.item ? (
        <section aria-labelledby="now-title" className="flex flex-col gap-3">
          <h2 id="now-title" className="font-display text-2xl font-bold">
            Now singing
          </h2>
          <Card lit className="flex items-center justify-between gap-3">
            <SongText item={playback.item} me={me.memberId} />
            {isHost ? (
              <Sheet
                trigger={<Button variant="secondary">Skip</Button>}
                title="Skip this song?"
                description={`${playback.item.singerName} is singing “${playback.item.song.title}”. This cannot be undone.`}
              >
                {(close) => (
                  <Button
                    variant="danger"
                    onClick={async () => {
                      await advance("skipped");
                      close();
                    }}
                  >
                    Skip the song
                  </Button>
                )}
              </Sheet>
            ) : null}
          </Card>
        </section>
      ) : null}

      <section aria-labelledby="queue-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 id="queue-title" className="font-display text-2xl font-bold">
            {queue.length === 1
              ? "1 song waiting"
              : `${queue.length} songs waiting`}
          </h2>
          {isHost ? null : (
            <p className="text-sm text-ulap">
              {session.rules.reservationsLocked
                ? "Reservations are paused"
                : `You have ${mine} of ${session.rules.maxActivePerGuest}`}
            </p>
          )}
        </div>
        {queue.length === 0 ? (
          <p className="text-lg text-ulap">
            Wala pang kanta. Reserve the first one on the Songs tab!
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {queue.map((item, index) => (
              <li key={item.id}>
                <Card
                  lit={item.memberId === me.memberId}
                  className="flex min-h-18 items-center gap-4 py-2 pr-2"
                >
                  <span className="w-6 shrink-0 text-right text-lg text-ulap tabular-nums">
                    {index + 1}
                  </span>
                  <SongText item={item} me={me.memberId} />
                  {isHost ? (
                    <ManageSong index={index} item={item} />
                  ) : item.memberId === me.memberId ? (
                    <CancelButton item={item} />
                  ) : null}
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function SongText({ item, me }: { item: QueueItem; me: string }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-lg leading-snug font-semibold break-words">
        {item.song.title}
      </p>
      <p className="truncate text-ulap">
        {item.memberId === me ? `${item.singerName} · You` : item.singerName}
      </p>
    </div>
  );
}

function CancelButton({ item }: { item: QueueItem }) {
  const { act } = useOpenRoom();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      disabled={busy}
      aria-label={`Remove ${item.song.title}`}
      onClick={async () => {
        setBusy(true);
        await act("DELETE", `/queue/${item.id}`);
        setBusy(false);
      }}
    >
      Remove
    </Button>
  );
}

/** Buttons rather than dragging, so that it works for everyone. */
function ManageSong({ item, index }: { item: QueueItem; index: number }) {
  const { snapshot, act } = useOpenRoom();
  const [busy, setBusy] = useState(false);
  const { queue } = snapshot;

  async function run(action: () => Promise<boolean>, close?: () => void) {
    setBusy(true);
    const worked = await action();
    setBusy(false);
    if (worked) close?.();
  }
  const move = (afterItemId: string | null) => () =>
    act("POST", `/queue/${item.id}/move`, { afterItemId });

  return (
    <Sheet
      trigger={
        <Button variant="ghost" aria-label={`Manage ${item.song.title}`}>
          Manage
        </Button>
      }
      title={item.song.title}
      description={`${item.singerName} · number ${index + 1} of ${queue.length}`}
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <Button
            disabled={busy || index === 0}
            onClick={() => run(move(null), close)}
          >
            Play next
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              disabled={busy || index === 0}
              onClick={() => run(move(neighbourFor(queue, index, "up")))}
            >
              Move up
            </Button>
            <Button
              variant="secondary"
              disabled={busy || index === queue.length - 1}
              onClick={() => run(move(neighbourFor(queue, index, "down")))}
            >
              Move down
            </Button>
          </div>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => run(() => act("DELETE", `/queue/${item.id}`), close)}
          >
            Remove from the queue
          </Button>
        </div>
      )}
    </Sheet>
  );
}
