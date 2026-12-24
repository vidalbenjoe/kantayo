"use client";

import { useState } from "react";
import type { RoomCode } from "@/shared/contracts/sessions";
import { Button } from "@/shared/ui/button";
import { QrCode } from "@/shared/ui/qr-code";
import { Sheet } from "@/shared/ui/sheet";

/** For guests who cannot see the TV, or are still on their way. */
export function Invite({ code }: { code: RoomCode }) {
  return (
    <Sheet
      trigger={<Button>Invite people</Button>}
      title="Invite people"
      description="Let them scan this, or send them the link."
    >
      <InviteDetails code={code} />
    </Sheet>
  );
}

function InviteDetails({ code }: { code: RoomCode }) {
  const [said, setSaid] = useState("");
  const link = `${location.origin}/join#t=${code.roomToken}`;

  async function share() {
    // Both need https, which tests at home do not have.
    if (navigator.share) {
      // Closing the phone's own sheet is not a mistake.
      await navigator.share({ title: "Kantayo", url: link }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(link).then(
        () => setSaid("Link copied. Paste it in a message."),
        () => setSaid("This phone did not allow copying. Use the code above."),
      );
    } else {
      setSaid(`They can go to ${location.host}/join and type the PIN.`);
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <QrCode text={link} label="Room QR code" className="w-full max-w-64" />
      <p>
        <span className="block text-sm text-ulap">
          Or go to {location.host}/join and type
        </span>
        <span className="text-4xl font-bold tracking-wider">
          {code.pin.replace(/^(...)(...)$/, "$1 $2")}
        </span>
      </p>
      <Button variant="secondary" className="w-full" onClick={share}>
        Send the link
      </Button>
      <p role="status">{said}</p>
    </div>
  );
}
