"use client";

import { Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { useOpenRoom } from "@/features/sessions";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { turnOf } from "../domain/turn";

/** Calls a singer to the microphone, whatever they are looking at. */
export function TurnNotice() {
  const { snapshot } = useOpenRoom();
  const turn = turnOf(snapshot);
  const [dismissed, setDismissed] = useState("");
  const id = turn?.id;
  const isNow = turn?.when === "now";

  useEffect(() => {
    if (!id) return;
    // Phones that can, and only while the page is open.
    navigator.vibrate?.(isNow ? [200, 100, 200] : 100);
    const before = document.title;
    document.title = isNow ? "Your turn!" : "You are next";
    return () => {
      document.title = before;
    };
  }, [id, isNow]);

  return (
    // Always there, because only changes inside it are read aloud.
    <div role="status" aria-label="Your turn">
      {turn && dismissed !== turn.id ? (
        <div
          className={cn(
            "flex items-center gap-3 rounded-pane border-2 py-2 pr-2 pl-4",
            isNow
              ? "border-mangga bg-mangga text-gabi"
              : "border-mangga bg-gabi-raised",
          )}
        >
          <Mic aria-hidden className="size-6 shrink-0" />
          <p className="min-w-0 flex-1">
            <span className="font-bold">
              {isNow ? "Ikaw na! Your turn." : "You are next."}
            </span>{" "}
            <span className="break-words">{turn.title}</span>
          </p>
          <Button
            variant="ghost"
            className={cn(
              isNow && "text-gabi not-data-disabled:hover:bg-mangga-hover",
            )}
            onClick={() => setDismissed(turn.id)}
          >
            OK
          </Button>
        </div>
      ) : null}
    </div>
  );
}
