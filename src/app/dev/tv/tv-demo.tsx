"use client";

import { useState } from "react";
import { TvButton } from "@/shared/ui/tv-button";
import { TvFocusArea } from "@/shared/ui/tv-focus-area";

const labels = ["Start karaoke", "Room code", "Volume", "Settings"];

/** Shows whether React and the TV components run on a given TV. */
export function TvDemo() {
  const [status, setStatus] = useState("Use the arrow keys, then press Enter.");

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-[3vw] p-[5%]">
      <h1 className="font-display text-tv-title font-extrabold">Kantayo TV</h1>
      <p className="text-tv-lyrics font-bold">Kanta tayo, kahit saan</p>
      <TvFocusArea
        className="grid w-fit grid-cols-2 gap-[1.5vw]"
        onBack={() => setStatus("Back was pressed.")}
      >
        {labels.map((label, index) => (
          <TvButton
            key={label}
            primary={index === 0}
            onClick={() => setStatus(`${label} was pressed.`)}
          >
            {label}
          </TvButton>
        ))}
      </TvFocusArea>
      <p role="status" className="text-tv-body text-ulap">
        {status}
      </p>
    </main>
  );
}
