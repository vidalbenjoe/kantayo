"use client";

import { useState } from "react";
import { patch } from "@/shared/client/api";
import type {
  AdminSongDetail,
  AdminSource,
  AssetKind,
  Rights,
} from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { RightsOption } from "./add-source";
import { Choice, Problem } from "./fields";
import { Lyrics } from "./lyrics";
import { Preview } from "./preview";
import { Upload } from "./upload";
import { useTask } from "./use-task";

const names = {
  youtube: "YouTube video",
  embedded_lyrics_video: "Video with lyrics in the picture",
  native: "Music with lyrics drawn by Kantayo",
};
const states: Record<AdminSource["status"], string> = {
  draft: "Not complete yet",
  ready: "Ready",
  disabled: "Switched off",
  broken: "Broken",
};
const files: Record<AdminSource["mode"], [AssetKind, string][]> = {
  embedded_lyrics_video: [["video", "Video (MP4 or WebM)"]],
  native: [
    ["instrumental", "Music without the singer (MP3 or WebM)"],
    ["background_image", "Background picture (optional)"],
    ["background_video", "Background video (optional)"],
  ],
};

export function SourceCard({
  source,
  rights,
  onChange,
}: {
  source: AdminSource;
  rights: Rights[];
  onChange: (song: AdminSongDetail) => void;
}) {
  const { busy, problem, run } = useTask();
  // Counts changes, so that an open preview loads again.
  const [version, setVersion] = useState(0);
  const isYouTube = source.provider === "youtube";
  const isDisabled = source.status === "disabled";
  const hasMain =
    isYouTube ||
    source.assets.some(({ kind }) => ["video", "instrumental"].includes(kind));
  const changed = (song: AdminSongDetail) => {
    setVersion((n) => n + 1);
    onChange(song);
  };
  const update = (changes: object) =>
    run(async () => {
      const { data } = await patch<AdminSongDetail>(
        `/admin/sources/${source.id}`,
        changes,
      );
      changed(data);
    });

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">
            {names[isYouTube ? "youtube" : source.mode]}
          </h3>
          <p className="text-ulap">{states[source.status]}</p>
        </div>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => update({ enabled: isDisabled })}
        >
          {isDisabled ? "Switch on" : "Switch off"}
        </Button>
      </div>

      {isYouTube
        ? null
        : files[source.mode].map(([kind, label]) => (
            <Upload
              key={kind}
              sourceId={source.id}
              kind={kind}
              label={label}
              current={source.assets.find((asset) => asset.kind === kind)}
              onChange={changed}
            />
          ))}
      {source.mode === "native" ? (
        <Lyrics source={source} onChange={changed} />
      ) : null}
      {hasMain && (source.mode !== "native" || source.lyrics.length) ? (
        <Preview sourceId={source.id} version={version} />
      ) : null}

      <Choice
        label="Who allows it?"
        value={source.rightsId}
        disabled={busy}
        hint={
          source.rightsCurrent
            ? undefined
            : "This permission is not valid today, so guests cannot see the song."
        }
        onChange={(event) => update({ rightsId: event.target.value })}
      >
        {rights
          .filter(
            ({ basis, id }) =>
              id === source.rightsId ||
              (basis === "platform_embed") === isYouTube,
          )
          .map((one) => (
            <RightsOption key={one.id} rights={one} />
          ))}
      </Choice>
      <Problem>{problem}</Problem>
    </Card>
  );
}
