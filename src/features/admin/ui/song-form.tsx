"use client";

import { useState, type FormEvent } from "react";
import type { AdminSongInput } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { SwitchField } from "@/shared/ui/switch-field";
import { TextField } from "@/shared/ui/text-field";
import { Choice, Problem } from "./fields";
import { useMe } from "./gate";
import { useTask } from "./use-task";

export const languages = [
  ["fil", "Filipino"],
  ["en", "English"],
  ["ceb", "Cebuano"],
  ["ilo", "Ilocano"],
  ["hil", "Hiligaynon"],
  ["war", "Waray"],
  ["es", "Spanish"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["zh", "Chinese"],
  ["und", "Not known"],
] as const;

export const emptySong: AdminSongInput = {
  title: "",
  artist: "",
  language: "fil",
  genre: null,
  year: null,
  explicit: false,
};

export function SongForm({
  song,
  label,
  onSave,
}: {
  song: AdminSongInput;
  label: string;
  onSave: (song: AdminSongInput) => Promise<unknown>;
}) {
  const { genres } = useMe();
  const { busy, problem, run } = useTask();
  const [explicit, setExplicit] = useState(song.explicit);
  const [said, setSaid] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name)).trim();
    setSaid("");
    const worked = await run(() =>
      onSave({
        title: text("title"),
        artist: text("artist"),
        language: text("language"),
        genre: text("genre") || null,
        year: text("year") ? Number(text("year")) : null,
        explicit,
      }),
    );
    if (worked) setSaid("Saved.");
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Title"
        name="title"
        required
        maxLength={200}
        defaultValue={song.title}
      />
      <TextField
        label="Artist"
        name="artist"
        required
        maxLength={200}
        defaultValue={song.artist}
      />
      <Choice label="Language" name="language" defaultValue={song.language}>
        {languages.some(([code]) => code === song.language) ? null : (
          <option>{song.language}</option>
        )}
        {languages.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </Choice>
      <Choice label="Genre" name="genre" defaultValue={song.genre ?? ""}>
        <option value="">None</option>
        {genres.map(({ slug, name }) => (
          <option key={slug} value={slug}>
            {name}
          </option>
        ))}
      </Choice>
      <TextField
        label="Year"
        name="year"
        type="number"
        min={1500}
        max={2200}
        defaultValue={song.year ?? ""}
      />
      <SwitchField
        label="Explicit lyrics"
        hint="Shown to guests before they reserve."
        checked={explicit}
        onChange={setExplicit}
      />
      <div className="flex items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={busy}>
          {label}
        </Button>
        <p role="status">{said}</p>
        <Problem>{problem}</Problem>
      </div>
    </form>
  );
}
