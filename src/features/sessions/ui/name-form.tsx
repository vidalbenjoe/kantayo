"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

export function NameForm({
  current,
  onSave,
}: {
  current: string;
  onSave: (name: string) => Promise<unknown>;
}) {
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    await onSave(name.trim());
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <TextField
        label="Name"
        maxLength={24}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Button type="submit" disabled={busy || !name.trim()}>
        Save name
      </Button>
    </form>
  );
}
