"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { HostControls } from "./host-controls";
import { PeopleList } from "./people-list";
import { useRoom } from "./use-room";

export function RoomScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { snapshot, code, connected, gone, problem, act } = useRoom(sessionId);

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

  if (!snapshot) return <RoomLoading connected={connected} />;

  const { session, me, members } = snapshot;
  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-start justify-between gap-4">
        <h1 className="min-w-0 font-display text-3xl font-extrabold break-words">
          {session.name}
        </h1>
        <Connection connected={connected} />
      </header>

      <p role="alert" className="font-semibold text-gumamela empty:hidden">
        {problem}
      </p>

      <p className="rounded-pane border border-gabi-raised bg-gabi-surface p-4 text-ulap">
        You are in! The songbook arrives in a later version of Kantayo.
      </p>

      {me.role === "host" ? (
        <HostControls session={session} code={code} act={act} />
      ) : null}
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

function Connection({ connected }: { connected: boolean }) {
  return (
    <p
      role="status"
      className={cn(
        "flex min-h-9 shrink-0 items-center gap-2 text-sm",
        connected ? "text-dagat" : "text-gumamela",
      )}
    >
      <span aria-hidden className="size-2.5 rounded-pane bg-current" />
      {connected ? "Connected" : "Reconnecting…"}
    </p>
  );
}

/** Unlit capiz panes in the shape of the room. */
export function RoomLoading({ connected = true }: { connected?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl font-extrabold">
        Opening the room…
      </h1>
      {connected ? null : <Connection connected={false} />}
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
