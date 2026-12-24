"use client";

import { useId, useState } from "react";
import { patch, post } from "@/shared/client/api";
import type {
  AdminSongDetail,
  AdminSource,
  LyricsUpload,
} from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Problem } from "./fields";
import { useTask } from "./use-task";

const colouring = {
  line: "coloured line by line",
  word: "coloured word by word",
  syllable: "coloured by syllable",
};
const offsetStep = 50;

export function Lyrics({
  source,
  onChange,
}: {
  source: AdminSource;
  onChange: (song: AdminSongDetail) => void;
}) {
  const id = useId();
  const { busy, problem, run } = useTask();
  const [report, setReport] = useState<LyricsUpload | null>(null);
  const hasMusic = source.durationMs !== null;

  const upload = (file: File) =>
    run(async () => {
      setReport(null);
      const { data } = await post<LyricsUpload>(
        `/admin/sources/${source.id}/lyrics`,
        {
          format: /\.json$/i.test(file.name) ? "json" : "lrc",
          text: await file.text(),
        },
      );
      setReport(data);
      if (data.song) onChange(data.song);
    });
  const update = (trackId: string, changes: object) =>
    run(async () => {
      const { data } = await patch<AdminSongDetail>(
        `/admin/lyrics/${trackId}`,
        changes,
      );
      onChange(data);
    });

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={id} className="font-semibold">
        Lyrics (LRC or JSON)
      </label>
      {hasMusic ? (
        <input
          id={id}
          type="file"
          accept=".lrc,.json,.txt"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
          className="min-h-12 file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-pane file:border file:border-line file:bg-gabi-raised file:px-5 file:font-semibold file:text-kapis"
        />
      ) : (
        <p className="text-ulap">
          Upload the music first, so that the times can be checked against it.
        </p>
      )}
      <Problem>{problem}</Problem>
      {report ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="font-semibold">
            {report.song
              ? report.problems.length
                ? "The lyrics were saved, except for these lines:"
                : "The lyrics were saved. Look at the preview, then choose them."
              : "Nothing could be used, so nothing was saved:"}
          </p>
          {report.problems.length ? (
            <ul className="max-h-48 list-disc overflow-y-auto pl-6 text-ulap">
              {report.problems.map(({ line, message }, index) => (
                <li key={index}>
                  Line {line}: {message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {source.lyrics.length ? (
        <ul className="flex flex-col gap-2">
          {source.lyrics.map((track) => (
            <li
              key={track.id}
              className="flex flex-wrap items-center gap-3 rounded-pane border border-line p-3"
            >
              <p className="min-w-56 flex-1">
                <span className="font-semibold">Version {track.version}</span>
                {track.isActive ? " · In use" : ""}
                <span className="block text-ulap">
                  {track.lines} lines, {colouring[track.granularity]}
                </span>
              </p>
              {track.isActive ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      update(track.id, {
                        offsetMs: track.offsetMs + offsetStep,
                      })
                    }
                  >
                    Earlier
                  </Button>
                  <span className="min-w-28 text-center tabular-nums">
                    {track.offsetMs === 0
                      ? "As in the file"
                      : `${(Math.abs(track.offsetMs) / 1000).toFixed(2)} s ${track.offsetMs > 0 ? "earlier" : "later"}`}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      update(track.id, {
                        offsetMs: track.offsetMs - offsetStep,
                      })
                    }
                  >
                    Later
                  </Button>
                </div>
              ) : (
                <Button
                  disabled={busy}
                  onClick={() => update(track.id, { activate: true })}
                >
                  Use these lyrics
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
