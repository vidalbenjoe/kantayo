"use client";

import { useCallback, useEffect, useState } from "react";
import { get, post } from "@/shared/client/api";
import type { OpenRoom, OpenRooms } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { explain } from "./explain";
import { Problem } from "./fields";
import { useMe } from "./gate";
import { useTask } from "./use-task";

const refreshMs = 10_000;
const time = (at: string) =>
  new Date(at).toLocaleTimeString("en", { timeStyle: "short" });

export function RoomsPage() {
  const [open, setOpen] = useState<OpenRooms | null>(null);
  const [failure, setFailure] = useState("");
  const load = useCallback(
    () =>
      get<OpenRooms>("/admin/rooms").then(
        ({ data }) => {
          setOpen(data);
          setFailure("");
        },
        (error: unknown) => setFailure(explain(error)),
      ),
    [],
  );
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, refreshMs);
    return () => clearInterval(timer);
  }, [load]);

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">Open rooms</h1>
      <p className="max-w-prose text-ulap">
        Updated every 10 seconds. The names of rooms and people, and PINs, are
        not shown here.
      </p>
      <Problem>{failure}</Problem>
      {open ? (
        <p role="status" className="text-lg font-semibold">
          {open.total === 0
            ? "No room is open."
            : open.total === 1
              ? "1 room is open."
              : `${open.total} rooms are open.`}
          {open.total > open.rooms.length
            ? ` These are the latest ${open.rooms.length}.`
            : ""}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {open?.rooms.map((room) => (
          <li key={room.id}>
            <Room room={room} onEnd={load} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Room({ room, onEnd }: { room: OpenRoom; onEnd: () => Promise<void> }) {
  const { role } = useMe();
  const { busy, problem, run } = useTask();
  // Enough to tell rooms apart, and to find one in the server's log
  const name = `Room ${room.id.slice(0, 8)}`;
  return (
    <Card className="flex flex-wrap items-center gap-4">
      <div className="min-w-64 flex-1">
        <p className="font-semibold">
          {name}
          <span className={room.tvOnline ? "text-dagat" : "text-ulap"}>
            {" "}
            · {room.tvOnline ? "TV connected" : "No TV"}
          </span>
        </p>
        <p className="break-words">
          {room.playing ? `Playing “${room.playing}”` : "Nothing is playing"}
        </p>
        <p className="text-ulap">
          {room.people === 1 ? "1 person" : `${room.people} people`},{" "}
          {room.waiting === 1 ? "1 song" : `${room.waiting} songs`} waiting.
          Opened {time(room.createdAt)}, last used {time(room.lastActivityAt)}.
        </p>
      </div>
      {role === "admin" ? (
        <Sheet
          trigger={
            <Button variant="secondary" aria-label={`End ${name}`}>
              End
            </Button>
          }
          title={`End ${name}?`}
          description="Everyone in it is sent out at once, also in the middle of a song. This cannot be undone."
        >
          {(close) => (
            <>
              <Button
                variant="danger"
                disabled={busy}
                onClick={async () => {
                  const worked = await run(async () => {
                    await post(`/admin/rooms/${room.id}/end`, {});
                    await onEnd();
                  });
                  if (worked) close();
                }}
              >
                End for everyone
              </Button>
              <Problem>{problem}</Problem>
            </>
          )}
        </Sheet>
      ) : null}
    </Card>
  );
}
