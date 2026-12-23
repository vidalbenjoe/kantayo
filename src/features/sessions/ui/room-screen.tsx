"use client";

import { Tabs } from "@base-ui/react/tabs";
import { BookOpen, ListMusic, Users } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import type { Connection } from "../domain/room-sync";
import { HostControls } from "./host-controls";
import { PeopleList } from "./people-list";
import { RoomContext } from "./room-context";
import { useRoom } from "./use-room";

const tabStyle =
  "flex min-h-16 flex-1 cursor-pointer items-center justify-center gap-2 border-t-4 border-transparent font-semibold text-ulap data-active:border-mangga data-active:text-kapis";

/** Songs and queue come from outside, so that rooms do not depend on them. */
export function RoomScreen({
  songs,
  queue,
}: {
  songs: ReactNode;
  queue: ReactNode;
}) {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { snapshot, connection, gone, problem, dismissProblem, act } =
    useRoom(sessionId);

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
    <RoomContext value={{ snapshot, act }}>
      <Tabs.Root defaultValue="songs" className="flex flex-col gap-4 pb-20">
        <header className="flex items-start justify-between gap-4">
          <h1 className="min-w-0 font-display text-3xl font-extrabold break-words">
            {session.name}
          </h1>
          <ConnectionStatus connection={connection} />
        </header>

        {/* Kept while hidden, so a search is still there when coming back. */}
        <Tabs.Panel value="songs" keepMounted>
          {songs}
        </Tabs.Panel>
        <Tabs.Panel value="queue">{queue}</Tabs.Panel>
        <Tabs.Panel value="room" className="flex flex-col gap-8 pt-4">
          {me.role === "host" ? (
            <HostControls session={session} act={act} />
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
        </Tabs.Panel>

        <Tabs.List className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-xl border-t border-line bg-gabi-surface pb-[env(safe-area-inset-bottom)]">
          <Tabs.Tab value="songs" className={tabStyle}>
            <BookOpen aria-hidden className="size-5" />
            Songs
          </Tabs.Tab>
          <Tabs.Tab value="queue" className={tabStyle}>
            <ListMusic aria-hidden className="size-5" />
            Queue
            {snapshot.queue.length > 0 ? (
              <span className="rounded-pane bg-gabi-raised px-2 text-kapis tabular-nums">
                {snapshot.queue.length}
              </span>
            ) : null}
          </Tabs.Tab>
          <Tabs.Tab value="room" className={tabStyle}>
            <Users aria-hidden className="size-5" />
            Room
          </Tabs.Tab>
        </Tabs.List>
        {/* Close to the thumb that caused it, and above any open sheet. */}
        <div
          role="alert"
          className="fixed inset-x-0 bottom-20 z-60 mx-auto max-w-xl px-4 empty:hidden"
        >
          {problem ? (
            <div className="flex items-center justify-between gap-3 rounded-pane border-2 border-gumamela bg-gabi-raised py-2 pr-2 pl-4">
              <p className="font-semibold">{problem}</p>
              <Button variant="ghost" onClick={dismissProblem}>
                OK
              </Button>
            </div>
          ) : null}
        </div>
      </Tabs.Root>
    </RoomContext>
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
