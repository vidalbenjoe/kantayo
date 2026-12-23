"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import type { Connection } from "../domain/room-sync";
import { HostControls } from "./host-controls";
import { PeopleList } from "./people-list";
import { useRoom } from "./use-room";

export function RoomScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { snapshot, connection, gone, problem, act } = useRoom(sessionId);

  if (gone) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="font-display text-4xl font-extrabold">{gone}</h1>
        <p className="text-lg text-ulap">
          Salamat for singing. You can join another room at any time.
        </p>
        <Link
          href="/join"
          className="flex min-h-14 items-center justify-center rounded-pane bg-mangga text-lg font-semibold text-gabi"
        >
          Join a room
        </Link>
      </div>
    );
  }

  if (!snapshot) return <RoomLoading connection={connection} />;

  const { session, me, members } = snapshot;
  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 font-display text-3xl font-extrabold break-words">
          {session.name}
        </h1>
        <ConnectionStatus connection={connection} />
      </header>

      <p role="alert" className="font-semibold text-gumamela empty:hidden">
        {problem}
      </p>

      <p className="rounded-pane border border-gabi-raised bg-gabi-surface p-4 text-ulap">
        You are in! The songbook arrives in a later version of Kantayo.
      </p>

      {me.role === "host" ? <HostControls session={session} act={act} /> : null}
      <PeopleList members={members} me={me} act={act} />

      <Button
        variant="ghost"
        onClick={async () => {
          if (await act("POST", "/leave")) router.replace("/join");
        }}
      >
        Leave the room
      </Button>
    </div>
  );
}

const statuses: Record<Connection, [text: string, colour: string]> = {
  live: ["Connected", "text-dagat"],
  slow: ["Connected, a little slow", "text-ulap"],
  offline: ["Reconnecting…", "text-gumamela"],
};

function ConnectionStatus({ connection }: { connection: Connection }) {
  const [text, colour] = statuses[connection];
  return (
    <p
      role="status"
      className={cn("flex min-h-9 shrink-0 items-center gap-2 text-sm", colour)}
    >
      <span aria-hidden className="size-2.5 rounded-pane bg-current" />
      {text}
    </p>
  );
}

/** Unlit capiz panes in the shape of the room. */
export function RoomLoading({
  connection = "live",
}: {
  connection?: Connection;
}) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl font-extrabold">
        Opening the room…
      </h1>
      {connection === "offline" ? (
        <ConnectionStatus connection={connection} />
      ) : null}
      {[0, 1, 2].map((pane) => (
        <div
          key={pane}
          aria-hidden
          className="h-16 rounded-pane border border-gabi-raised bg-gabi-surface"
        />
      ))}
    </div>
  );
}
