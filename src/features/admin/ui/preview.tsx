"use client";

import { useEffect, useRef, useState } from "react";
import { get } from "@/shared/client/api";
import type { PlayableDescriptor } from "@/shared/contracts/player";
import { Button } from "@/shared/ui/button";
import { Problem } from "./fields";
import { useTask } from "./use-task";

/** The TV page itself in a frame, so what you see is what the TV shows. */
export function Preview({
  sourceId,
  version,
}: {
  sourceId: string;
  version: number;
}) {
  const [isOpen, setOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const { problem, run } = useTask();

  useEffect(() => {
    if (!isOpen) return;
    const load = () =>
      run(async () => {
        const { data } = await get<PlayableDescriptor>(
          `/admin/sources/${sourceId}/preview`,
        );
        frame.current?.contentWindow?.postMessage(
          { preview: data },
          location.origin,
        );
      });
    const onMessage = ({ origin, source, data }: MessageEvent) => {
      const isOurs = source === frame.current?.contentWindow;
      if (origin === location.origin && isOurs && data === "preview-ready") {
        void load();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [isOpen, sourceId, run]);

  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="secondary" onClick={() => setOpen(!isOpen)}>
        {isOpen ? "Close the preview" : "Preview as on the TV"}
      </Button>
      {isOpen ? (
        <iframe
          // A new frame for every change, so that it never shows an old one
          key={version}
          ref={frame}
          src="/tv#preview"
          title="Preview"
          allow="autoplay"
          className="aspect-video w-full rounded-pane border border-line"
        />
      ) : null}
      <Problem>{problem}</Problem>
    </div>
  );
}
