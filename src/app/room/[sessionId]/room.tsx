"use client";

import { SongBrowser } from "@/features/catalog";
import { NowPlaying } from "@/features/playback";
import { QueuePanel, ReserveButton } from "@/features/queue";
import { RoomScreen } from "@/features/sessions";

/** Puts the features of a room together. They know nothing of each other. */
export function Room() {
  return (
    <RoomScreen
      songs={<SongBrowser action={(song) => <ReserveButton song={song} />} />}
      queue={
        <>
          <NowPlaying />
          <QueuePanel />
        </>
      }
    />
  );
}
