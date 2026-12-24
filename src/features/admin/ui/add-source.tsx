"use client";

import Link from "next/link";
import { useState } from "react";
import { videoIdIn } from "@/features/catalog";
import { post } from "@/shared/client/api";
import type { AdminSongDetail, Rights } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { TextField } from "@/shared/ui/text-field";
import { Choice, Problem } from "./fields";
import { useTask } from "./use-task";

const kinds = {
  youtube: "A YouTube video",
  video: "A video file with lyrics in the picture",
  native: "Music, with lyrics drawn by Kantayo",
};

export function AddSource({
  songId,
  rights,
  onChange,
}: {
  songId: string;
  rights: Rights[];
  onChange: (song: AdminSongDetail) => void;
}) {
  const [kind, setKind] = useState<keyof typeof kinds>("youtube");
  const [link, setLink] = useState("");
  const [rightsId, setRightsId] = useState("");
  const { busy, problem, run } = useTask();
  const videoId = videoIdIn(link);
  // Embedding is a permission of its own, and covers nothing but YouTube.
  const fitting = rights.filter(
    ({ basis }) => (basis === "platform_embed") === (kind === "youtube"),
  );
  const chosen = fitting.some(({ id }) => id === rightsId)
    ? rightsId
    : (fitting[0]?.id ?? "");

  return (
    <Card className="flex flex-col gap-4">
      <h3 className="text-lg font-bold">Add a video or music</h3>
      <Choice
        label="What do you have?"
        value={kind}
        onChange={(event) => setKind(event.target.value as keyof typeof kinds)}
      >
        {Object.entries(kinds).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </Choice>
      {kind === "youtube" ? (
        <TextField
          label="YouTube link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          error={
            link && !videoId ? "This link does not lead to a video." : undefined
          }
        />
      ) : null}
      {fitting.length ? (
        <Choice
          label="Who allows it?"
          value={chosen}
          onChange={(event) => setRightsId(event.target.value)}
        >
          {fitting.map((one) => (
            <RightsOption key={one.id} rights={one} />
          ))}
        </Choice>
      ) : (
        <p>
          First{" "}
          <Link href="/admin/rights" className="underline underline-offset-4">
            write down who allows it
          </Link>
          {kind === "youtube"
            ? ", with “YouTube embedding” as the reason."
            : "."}
        </p>
      )}
      <Button
        className="self-start"
        disabled={busy || !chosen || (kind === "youtube" && !videoId)}
        onClick={() =>
          run(async () => {
            const { data } = await post<AdminSongDetail>(
              `/admin/songs/${songId}/sources`,
              kind === "native"
                ? { mode: "native", rightsId: chosen }
                : {
                    mode: "embedded_lyrics_video",
                    rightsId: chosen,
                    ...(kind === "youtube" ? { videoId } : {}),
                  },
            );
            setLink("");
            onChange(data);
          })
        }
      >
        Add
      </Button>
      <Problem>{problem}</Problem>
    </Card>
  );
}

export function RightsOption({ rights }: { rights: Rights }) {
  return (
    <option value={rights.id}>
      {rights.licensor}: {rights.reference.slice(0, 60)}
      {rights.isCurrent ? "" : " (not valid today)"}
    </option>
  );
}
