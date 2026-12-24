"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { get, patch, post } from "@/shared/client/api";
import type { AdminSongDetail, Rights } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { AddSource } from "./add-source";
import { explain } from "./explain";
import { Problem } from "./fields";
import { emptySong, SongForm } from "./song-form";
import { SongState } from "./song-list";
import { SourceCard } from "./source-card";
import { useTask } from "./use-task";

export function NewSong() {
  const router = useRouter();
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">Add a song</h1>
      <p className="max-w-prose text-ulap">
        It starts as a draft that only admins see. Next you add its video or
        music, and publish it.
      </p>
      <SongForm
        song={emptySong}
        label="Create the draft"
        onSave={async (song) => {
          const { data } = await post<AdminSongDetail>("/admin/songs", song);
          router.push(`/admin/songs/${data.id}`);
        }}
      />
    </>
  );
}

export function SongEditor() {
  const { songId } = useParams<{ songId: string }>();
  const [song, setSong] = useState<AdminSongDetail | null>(null);
  const [rights, setRights] = useState<Rights[]>([]);
  const [failure, setFailure] = useState("");
  const { busy, problem, run } = useTask();

  useEffect(() => {
    let current = true;
    Promise.all([
      get<AdminSongDetail>(`/admin/songs/${songId}`),
      get<{ rights: Rights[] }>("/admin/rights"),
    ]).then(
      ([one, all]) => {
        if (!current) return;
        setSong(one.data);
        setRights(all.data.rights);
      },
      (error: unknown) => current && setFailure(explain(error)),
    );
    return () => {
      current = false;
    };
  }, [songId]);

  if (failure) return <Problem>{failure}</Problem>;
  if (!song) return <p role="status">Loading the song…</p>;

  const setStatus = (action: "publish" | "archive") => () =>
    run(async () => {
      const { data } = await post<AdminSongDetail>(
        `/admin/songs/${song.id}/${action}`,
        {},
      );
      setSong(data);
    });
  const isPublished = song.status === "published";

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href="/admin"
          className="flex min-h-12 items-center underline underline-offset-4"
        >
          All songs
        </Link>
        <h1 className="font-display text-4xl font-extrabold break-words">
          {song.title}
        </h1>
        <p className="text-lg text-ulap">
          {song.artist}
          {song.status === "linked" ? "" : ` · ${song.number}`}
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-4">
        <p className="min-w-64 flex-1">
          <SongState song={song} />
          <span className="block text-ulap">
            {song.canPublish
              ? isPublished
                ? "Guests can find and reserve it."
                : "Everything is ready to publish it."
              : "It needs a complete video or music file with rights that are valid today."}
          </span>
        </p>
        {isPublished ? null : (
          <Button
            disabled={busy || !song.canPublish}
            onClick={setStatus("publish")}
          >
            Publish
          </Button>
        )}
        {song.status === "archived" || song.status === "linked" ? null : (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={setStatus("archive")}
          >
            {isPublished ? "Take it out of the songbook" : "Archive"}
          </Button>
        )}
        <Problem>{problem}</Problem>
      </Card>

      <section aria-labelledby="sources" className="flex flex-col gap-4">
        <h2 id="sources" className="font-display text-2xl font-bold">
          Video or music
        </h2>
        {song.sources.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            rights={rights}
            onChange={setSong}
          />
        ))}
        <AddSource songId={song.id} rights={rights} onChange={setSong} />
      </section>

      <section aria-labelledby="details" className="flex flex-col gap-4">
        <h2 id="details" className="font-display text-2xl font-bold">
          Details
        </h2>
        <SongForm
          song={song}
          label="Save details"
          onSave={async (changes) => {
            const { data } = await patch<AdminSongDetail>(
              `/admin/songs/${song.id}`,
              changes,
            );
            setSong(data);
          }}
        />
      </section>

      <section aria-labelledby="history" className="flex flex-col gap-2">
        <h2 id="history" className="font-display text-2xl font-bold">
          Latest changes
        </h2>
        <ul className="text-ulap">
          {song.history.map(({ action, at }, index) => (
            <li key={index}>
              {actions[action] ?? action} · {new Date(at).toLocaleString()}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const actions: Record<string, string> = {
  "song.create": "Song added",
  "song.update": "Details changed",
  "song.publish": "Published",
  "song.archive": "Archived",
  "song.import": "Imported",
  "source.add": "Video or music added",
  "source.update": "Video or music changed",
  "media.upload": "File uploaded",
  "lyrics.add": "Lyrics uploaded",
  "lyrics.activate": "Lyrics chosen",
  "lyrics.offset": "Lyrics timing changed",
};
