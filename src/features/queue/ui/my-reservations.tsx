"use client";

import { useOpenRoom } from "@/features/sessions";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { describePlace } from "../domain/place";
import { CancelButton } from "./queue-panel";

/** This person's own songs, with their place in the whole queue. */
export function MyReservations() {
  const { snapshot, openTab } = useOpenRoom();
  const { queue, me, playback } = snapshot;
  const mine = queue
    .map((item, index) => ({ item, place: index + 1 }))
    .filter(({ item }) => item.memberId === me.memberId);
  const now = playback.item?.memberId === me.memberId ? playback.item : null;

  return (
    <section aria-label="Your songs" className="flex flex-col gap-3">
      <h2 className="font-display text-2xl font-bold">Your songs</h2>
      {now ? (
        <Card lit>
          <p className="text-lg font-semibold break-words">{now.song.title}</p>
          <p className="text-mangga">Now singing</p>
        </Card>
      ) : null}
      {mine.length ? (
        <ol className="flex flex-col gap-2">
          {mine.map(({ item, place }) => (
            <li key={item.id}>
              <Card className="flex min-h-18 items-center gap-4 py-2 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="text-lg leading-snug font-semibold break-words">
                    {item.song.title}
                  </p>
                  <p className="text-ulap">{describePlace(place)}</p>
                </div>
                <CancelButton item={item} />
              </Card>
            </li>
          ))}
        </ol>
      ) : now ? null : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-ulap">You have no songs waiting.</p>
          <Button onClick={() => openTab("songs")}>Find a song</Button>
        </div>
      )}
    </section>
  );
}
