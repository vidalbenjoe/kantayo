"use client";

import { useState } from "react";
import { useOpenRoom } from "@/features/sessions";
import { Button } from "@/shared/ui/button";
import { describePlace } from "../domain/place";

/** Reserves a song, or says why there is nothing to press. */
export function ReserveButton({
  song,
}: {
  song: { id: string; title: string };
}) {
  const { snapshot, act } = useOpenRoom();
  const [busy, setBusy] = useState(false);
  const { queue, playback, session, me } = snapshot;
  const { rules } = session;

  const isMine = (memberId: string) => memberId === me.memberId;
  const place = queue.findIndex(
    (item) => item.song.id === song.id && isMine(item.memberId),
  );
  if (place >= 0) {
    return <Note highlight>{describePlace(place + 1)}</Note>;
  }
  if (!rules.allowDuplicateSongs) {
    if (playback.item?.song.id === song.id) return <Note>Playing now</Note>;
    if (queue.some((item) => item.song.id === song.id)) {
      return <Note>In the queue</Note>;
    }
  }
  if (rules.reservationsLocked && me.role !== "host") {
    return <Note>Paused</Note>;
  }

  return (
    <Button
      disabled={busy}
      aria-label={`Reserve ${song.title}`}
      onClick={async () => {
        setBusy(true);
        await act("POST", "/queue", { songId: song.id });
        setBusy(false);
      }}
    >
      Reserve
    </Button>
  );
}

function Note({
  children,
  highlight = false,
}: {
  children: string;
  highlight?: boolean;
}) {
  return (
    <p
      role="status"
      className={`shrink-0 px-2 text-sm font-semibold ${highlight ? "text-mangga" : "text-ulap"}`}
    >
      {children}
    </p>
  );
}
