"use client";

import Link from "next/link";
import { useState } from "react";
import { post } from "@/shared/client/api";
import type { ImportCheck, ImportResult } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { SwitchField } from "@/shared/ui/switch-field";
import { Problem } from "./fields";
import { useTask } from "./use-task";

/** The last step of every import. Give it a new key for every new check. */
export function ConfirmImport({
  check,
  source,
  describeRow,
}: {
  check: ImportCheck;
  /** Where the songs come from, for the heading. */
  source: string;
  describeRow: (row: number) => string;
}) {
  const { busy, problem, run } = useTask();
  const [publish, setPublish] = useState(true);
  const [result, setResult] = useState<ImportResult | null>(null);
  const added = check.total - check.existing.length;

  if (result) {
    return (
      <Card>
        <p role="status" className="text-lg font-semibold">
          {result.created} added, {result.published} of them published.
        </p>
        <Link
          href="/admin"
          className="flex min-h-12 items-center underline underline-offset-4"
        >
          See the songs
        </Link>
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-4">
      <p role="status" className="text-lg font-semibold">
        {added === 1 ? "1 new song" : `${added} new songs`} in {source}
      </p>
      {check.existing.length ? (
        <p className="text-ulap">
          {check.existing.length} already in the songbook will be skipped:{" "}
          {check.existing.slice(0, 20).map(describeRow).join(", ")}
          {check.existing.length > 20 ? " and more" : ""}.
        </p>
      ) : null}
      <SwitchField
        label="Publish songs with a YouTube link"
        hint="Others stay drafts until you add their files."
        checked={publish}
        onChange={setPublish}
      />
      <Button
        className="self-start"
        disabled={busy || added === 0}
        onClick={() =>
          run(async () => {
            const { data } = await post<ImportResult>(
              `/admin/imports/${check.importId}/commit`,
              { publish },
            );
            setResult(data);
          })
        }
      >
        Add the songs
      </Button>
      <Problem>{problem}</Problem>
    </Card>
  );
}
