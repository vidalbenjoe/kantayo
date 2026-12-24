"use client";

import { SongBrowser } from "@/features/catalog";
import { NowPlaying } from "@/features/playback";
import { QueuePanel, ReserveButton } from "@/features/queue";
import { RoomScreen, useOpenRoom } from "@/features/sessions";

function Songbook() {
  const { snapshot } = useOpenRoom();
  return (
    <SongBrowser
      sessionId={snapshot.session.id}
      action={(song) => <ReserveButton song={song} />}
    />
  );
}

/** Puts the features of a room together. They know nothing of each other. */
export function Room() {
  return (
    <RoomScreen
      songs={<Songbook />}
      queue={
        <>
          <NowPlaying />
          <QueuePanel />
        </>
      }
    />
  );
}
