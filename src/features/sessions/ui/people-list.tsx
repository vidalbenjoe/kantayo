"use client";

import type { RoomMember, SessionSnapshot } from "@/shared/contracts/sessions";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { NameForm } from "./name-form";
import type { RoomActions } from "./use-room";

type PeopleListProps = {
  members: RoomMember[];
  me: SessionSnapshot["me"];
  act: RoomActions;
};

export function PeopleList({ members, me, act }: PeopleListProps) {
  return (
    <section aria-labelledby="people-title" className="flex flex-col gap-4">
      <h2 id="people-title" className="font-display text-2xl font-bold">
        {members.length === 1 ? "1 singer" : `${members.length} singers`}
      </h2>
      <ul className="flex flex-col gap-2">
        {members.map((member) => {
          const isMe = member.memberId === me.memberId;
          return (
            <li key={member.memberId}>
              <Card
                lit={isMe}
                className="flex min-h-16 items-center justify-between gap-3 py-2"
              >
                <p
                  className={cn(
                    "min-w-0 truncate",
                    !member.online && "text-ulap",
                  )}
                >
                  <span className="font-semibold">{member.displayName}</span>
                  <span className="text-sm text-ulap">
                    {isMe ? " · You" : ""}
                    {member.role === "host" ? " · Host" : ""}
                    {member.online ? "" : " · Away"}
                  </span>
                </p>
                {isMe ? (
                  <Sheet
                    trigger={<Button variant="ghost">Edit</Button>}
                    title="Change your name"
                  >
                    {(close) => (
                      <NameForm
                        current={member.displayName}
                        onSave={async (displayName) => {
                          const done = await act("PATCH", "/members/me", {
                            displayName,
                          });
                          if (done) close();
                        }}
                      />
                    )}
                  </Sheet>
                ) : me.role === "host" ? (
                  <Sheet
                    trigger={
                      <Button
                        variant="ghost"
                        aria-label={`Manage ${member.displayName}`}
                      >
                        Manage
                      </Button>
                    }
                    title={member.displayName}
                  >
                    {(close) => (
                      <ManagePerson member={member} act={act} close={close} />
                    )}
                  </Sheet>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ManagePerson({
  member,
  act,
  close,
}: {
  member: RoomMember;
  act: RoomActions;
  close: () => void;
}) {
  const path = `/members/${member.memberId}`;
  return (
    <div className="flex flex-col gap-6">
      <NameForm
        current={member.displayName}
        onSave={async (displayName) => {
          if (await act("PATCH", path, { displayName })) close();
        }}
      />
      <div className="flex flex-col gap-2 border-t border-line pt-6">
        <Button
          variant="danger"
          onClick={async () => {
            if (await act("DELETE", path)) close();
          }}
        >
          Remove from the room
        </Button>
        <Button
          variant="secondary"
          onClick={async () => {
            // Without a new code, they could come back with a private window.
            if (
              (await act("DELETE", path)) &&
              (await act("POST", "/pairing/rotate"))
            ) {
              close();
            }
          }}
        >
          Remove and change the room code
        </Button>
      </div>
    </div>
  );
}
