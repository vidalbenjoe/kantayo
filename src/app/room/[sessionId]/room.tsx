"use client";

import { FavoritesProvider, MySongs, SongBrowser } from "@/features/catalog";
import { NowPlaying } from "@/features/playback";
import {
  MyReservations,
  QueuePanel,
  ReserveButton,
  TurnNotice,
} from "@/features/queue";
import { RoomScreen, useOpenRoom } from "@/features/sessions";
import type { Song } from "@/shared/contracts/catalog";

const reserve = (song: Song) => <ReserveButton song={song} />;

function Songbook() {
  const { snapshot } = useOpenRoom();
  return <SongBrowser sessionId={snapshot.session.id} action={reserve} />;
}

/** Puts the features of a room together. They know nothing of each other. */
export function Room() {
  return (
    <FavoritesProvider>
      <RoomScreen
        songs={<Songbook />}
        queue={
          <>
            <NowPlaying />
            <QueuePanel />
          </>
        }
        mine={
          <>
            <MyReservations />
            <MySongs action={reserve} />
          </>
        }
        notice={<TurnNotice />}
      />
    </FavoritesProvider>
  );
}
