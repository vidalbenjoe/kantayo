"use client";

import { useEffect, useState, type FormEvent } from "react";
import { get, patch, post } from "@/shared/client/api";
import type { Rights, RightsInput } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { TextField } from "@/shared/ui/text-field";
import { explain } from "./explain";
import { Choice, Problem } from "./fields";
import { useTask } from "./use-task";

const bases: Record<Rights["basis"], string> = {
  owned: "We made it",
  commissioned: "Made for us, and paid for",
  licensed: "Licensed from the owner",
  public_domain: "Public domain",
  platform_embed: "YouTube embedding",
};

export function RightsPage() {
  const [rights, setRights] = useState<Rights[] | null>(null);
  const [failure, setFailure] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    get<{ rights: Rights[] }>("/admin/rights").then(
      ({ data }) => current && setRights(data.rights),
      (error: unknown) => current && setFailure(explain(error)),
    );
    return () => {
      current = false;
    };
  }, []);

  function put(saved: Rights) {
    setRights((all) => {
      const known = all?.some(({ id }) => id === saved.id);
      return known
        ? all!.map((one) => (one.id === saved.id ? saved : one))
        : [saved, ...(all ?? [])];
    });
    setEditing(null);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl font-extrabold">Rights</h1>
        <Button onClick={() => setEditing("new")}>Add a permission</Button>
      </div>
      <p className="max-w-prose text-ulap">
        Every video and piece of music needs a permission that is valid today.
        When it ends, its songs disappear from the songbook by themselves.
      </p>
      <Problem>{failure}</Problem>
      {editing === "new" ? (
        <RightsForm
          onSave={async (input) =>
            put((await post<Rights>("/admin/rights", input)).data)
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}
      <ul className="flex flex-col gap-4">
        {rights?.map((one) => (
          <li key={one.id}>
            {editing === one.id ? (
              <RightsForm
                rights={one}
                onSave={async (input) =>
                  put(
                    (await patch<Rights>(`/admin/rights/${one.id}`, input))
                      .data,
                  )
                }
                onCancel={() => setEditing(null)}
              />
            ) : (
              <Card className="flex flex-wrap items-center gap-4">
                <div className="min-w-64 flex-1">
                  <p className="text-lg font-semibold">{one.licensor}</p>
                  <p className="break-words">
                    {bases[one.basis]} · {one.reference}
                  </p>
                  <p className={one.isCurrent ? "text-ulap" : "text-gumamela"}>
                    {one.isCurrent ? "Valid" : "Not valid today"}, from{" "}
                    {one.validFrom}{" "}
                    {one.validUntil ? `to ${one.validUntil}` : "with no end"} ·{" "}
                    {one.songs === 1 ? "1 song" : `${one.songs} songs`}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  aria-label={`Edit ${one.licensor}`}
                  onClick={() => setEditing(one.id)}
                >
                  Edit
                </Button>
              </Card>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

const listOf = (text: string) =>
  text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

function RightsForm({
  rights,
  onSave,
  onCancel,
}: {
  rights?: Rights;
  onSave: (input: RightsInput) => Promise<unknown>;
  onCancel: () => void;
}) {
  const { busy, problem, run } = useTask();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name)).trim();
    void run(() =>
      onSave({
        licensor: text("licensor"),
        basis: text("basis") as Rights["basis"],
        reference: text("reference"),
        territories: listOf(text("territories")),
        covers: listOf(text("covers")),
        validFrom: text("validFrom"),
        validUntil: text("validUntil") || null,
        notes: text("notes"),
      }),
    );
  }

  return (
    <Card>
      <form
        aria-label="Permission"
        onSubmit={submit}
        className="grid gap-4 sm:grid-cols-2"
      >
        <TextField
          label="Who gives it"
          name="licensor"
          required
          maxLength={200}
          defaultValue={rights?.licensor}
        />
        <Choice
          label="Why we may use it"
          name="basis"
          defaultValue={rights?.basis ?? "licensed"}
        >
          {Object.entries(bases).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </Choice>
        <TextField
          label="Where the proof is"
          hint="A contract number, a link or a folder."
          name="reference"
          required
          maxLength={500}
          defaultValue={rights?.reference}
        />
        <TextField
          label="What it covers"
          hint="For example: public performance, lyrics. Separate with commas."
          name="covers"
          defaultValue={rights?.covers.join(", ")}
        />
        <TextField
          label="Valid from"
          name="validFrom"
          type="date"
          required
          defaultValue={rights?.validFrom}
        />
        <TextField
          label="Valid until"
          hint="Empty means that it has no end."
          name="validUntil"
          type="date"
          defaultValue={rights?.validUntil ?? ""}
        />
        <TextField
          label="Countries"
          hint="For example: PH. Separate with commas."
          name="territories"
          defaultValue={rights?.territories.join(", ")}
        />
        <TextField
          label="Notes"
          name="notes"
          maxLength={2000}
          defaultValue={rights?.notes}
        />
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <Button type="submit" disabled={busy}>
            Save the permission
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Problem>{problem}</Problem>
        </div>
      </form>
    </Card>
  );
}
