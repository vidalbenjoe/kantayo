"use client";

import Link from "next/link";
import { useState } from "react";
import { post } from "@/shared/client/api";
import type { ImportCheck, ImportResult } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { SwitchField } from "@/shared/ui/switch-field";
import { Problem } from "./fields";
import { useMe } from "./gate";
import { useTask } from "./use-task";

const example = [
  "title,artist,language,genre,year,explicit,youtube",
  "Awit Ko,Ang Koro,fil,opm-ballad,2001,no,",
].join("\r\n");

export function ImportPage() {
  const { genres } = useMe();
  const { busy, problem, run } = useTask();
  const [name, setName] = useState("");
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [publish, setPublish] = useState(true);
  const [result, setResult] = useState<ImportResult | null>(null);
  const added = check ? check.total - check.existing.length : 0;

  const read = (file: File) =>
    run(async () => {
      setName(file.name);
      setCheck(null);
      setResult(null);
      const { data } = await post<ImportCheck>("/admin/imports", {
        csv: await file.text(),
      });
      setCheck(data);
    });

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">
        Import from a spreadsheet
      </h1>
      <div className="flex max-w-prose flex-col gap-3 text-ulap">
        <p>
          Save the spreadsheet as CSV (UTF-8), with these names in the first
          row. Title, artist and language must be filled in, the others may be
          empty.
        </p>
        <p className="font-semibold text-kapis">
          title, artist, language, genre, year, explicit, youtube
        </p>
        <p>
          Language is a code such as fil, ceb or en. Genres are{" "}
          {genres.map(({ slug }) => slug).join(", ")}.
        </p>
        <a
          download="kantayo-songs.csv"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${example}`)}`}
          className="flex min-h-12 items-center self-start underline underline-offset-4"
        >
          Download an example
        </a>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="csv" className="font-semibold">
          CSV file
        </label>
        <input
          id="csv"
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void read(file);
          }}
          className="min-h-12 file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-pane file:border file:border-line file:bg-gabi-raised file:px-5 file:font-semibold file:text-kapis"
        />
      </div>
      <Problem>{problem}</Problem>

      {check?.errors.length ? (
        <section aria-labelledby="errors" className="flex flex-col gap-3">
          <h2 id="errors" className="font-display text-2xl font-bold">
            {check.errors.length === 1
              ? "1 thing to correct"
              : `${check.errors.length} things to correct`}
          </h2>
          <p>Nothing was added. Correct {name} and choose it again.</p>
          <ul className="max-h-96 list-disc overflow-y-auto pl-6" tabIndex={0}>
            {check.errors.map(({ row, message }, index) => (
              <li key={index}>
                Row {row}: {message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {check?.importId && !result ? (
        <Card className="flex flex-col gap-4">
          <p className="text-lg font-semibold">
            {added === 1 ? "1 new song" : `${added} new songs`} in {name}
          </p>
          {check.existing.length ? (
            <p className="text-ulap">
              {check.existing.length} already in the songbook will be skipped:
              rows {check.existing.slice(0, 20).join(", ")}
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
        </Card>
      ) : null}
      {result ? (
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
      ) : null}
    </>
  );
}
