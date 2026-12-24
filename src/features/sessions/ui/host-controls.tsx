"use client";

import { useState } from "react";
import type { SessionSnapshot } from "@/shared/contracts/sessions";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { SwitchField } from "@/shared/ui/switch-field";
import { TextField } from "@/shared/ui/text-field";
import { Invite } from "./invite";
import { useRoomCode, type RoomActions } from "./use-room";

type HostControlsProps = {
  session: SessionSnapshot["session"];
  act: RoomActions;
};

export function HostControls({ session, act }: HostControlsProps) {
  const [busy, setBusy] = useState(false);
  const { rules } = session;
  const code = useRoomCode(session.id, session.codeVersion);

  async function change(changes: object) {
    setBusy(true);
    await act("PATCH", "", changes);
    setBusy(false);
  }

  return (
    <section aria-labelledby="host-title" className="flex flex-col gap-4">
      <h2 id="host-title" className="font-display text-2xl font-bold">
        Host controls
      </h2>
      <Card className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-ulap">Room PIN</p>
          <p className="text-3xl font-bold tracking-wider" data-testid="pin">
            {code ? code.pin.replace(/^(...)(...)$/, "$1 $2") : "··· ···"}
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await act("POST", "/pairing/rotate");
            setBusy(false);
          }}
        >
          New code
        </Button>
      </Card>
      {code && !rules.joiningLocked ? <Invite code={code} /> : null}
      <SwitchField
        label="Lock the room"
        hint="Nobody new can join."
        checked={rules.joiningLocked}
        disabled={busy}
        onChange={(joiningLocked) => change({ joiningLocked })}
      />
      <SwitchField
        label="Lock reservations"
        hint="Guests cannot add songs."
        checked={rules.reservationsLocked}
        disabled={busy}
        onChange={(reservationsLocked) => change({ reservationsLocked })}
      />
      <p className="text-ulap">
        Each guest can have{" "}
        {rules.maxActivePerGuest === 1
          ? "1 song"
          : `${rules.maxActivePerGuest} songs`}{" "}
        waiting.{" "}
        {rules.allowDuplicateSongs
          ? "The same song may wait twice."
          : "A song can wait only once."}
      </p>
      <Sheet
        trigger={<Button variant="secondary">Room settings</Button>}
        title="Room settings"
      >
        {(close) => (
          <RoomSettings
            session={session}
            onSave={async (changes) => {
              if (await act("PATCH", "", changes)) close();
            }}
          />
        )}
      </Sheet>
      <Sheet
        trigger={<Button variant="ghost">End session</Button>}
        title="End the session?"
        description="Everyone will leave the room, and the codes will stop working."
      >
        <Button variant="danger" onClick={() => act("POST", "/end")}>
          End for everyone
        </Button>
      </Sheet>
    </section>
  );
}

function RoomSettings({
  session,
  onSave,
}: {
  session: SessionSnapshot["session"];
  onSave: (changes: object) => Promise<void>;
}) {
  const [name, setName] = useState(session.name);
  const [limit, setLimit] = useState(session.rules.maxActivePerGuest);
  const [duplicates, setDuplicates] = useState(
    session.rules.allowDuplicateSongs,
  );
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex flex-col gap-5">
      <TextField
        label="Room name"
        maxLength={60}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="flex min-h-12 items-center justify-between gap-4">
        <label htmlFor="song-limit" className="font-semibold">
          Songs each guest can have waiting
        </label>
        <select
          id="song-limit"
          value={limit}
          onChange={(event) => setLimit(Number(event.target.value))}
          className="min-h-12 min-w-20 rounded-pane border border-line bg-gabi px-4"
        >
          {[1, 2, 3, 4, 5, 10].map((count) => (
            <option key={count}>{count}</option>
          ))}
        </select>
      </div>
      <SwitchField
        label="Allow the same song twice"
        hint="Two people can have one song waiting."
        checked={duplicates}
        onChange={setDuplicates}
      />
      <Button
        disabled={busy || !name.trim()}
        onClick={async () => {
          setBusy(true);
          await onSave({
            name: name.trim(),
            maxActivePerGuest: limit,
            allowDuplicateSongs: duplicates,
          });
          setBusy(false);
        }}
      >
        Save settings
      </Button>
    </div>
  );
}
