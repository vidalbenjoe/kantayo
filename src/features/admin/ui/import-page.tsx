"use client";

import { useState } from "react";
import { post } from "@/shared/client/api";
import type { ImportCheck } from "@/shared/contracts/admin";
import { ConfirmImport } from "./confirm-import";
import { Problem } from "./fields";
import { useMe } from "./gate";
import { PlaylistImport } from "./playlist-import";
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

  const read = (file: File) =>
    run(async () => {
      setName(file.name);
      setCheck(null);
      const { data } = await post<ImportCheck>("/admin/imports", {
        csv: await file.text(),
      });
      setCheck(data);
    });

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">Import songs</h1>
      <h2 className="font-display text-2xl font-bold">From a spreadsheet</h2>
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

      {check?.importId ? (
        <ConfirmImport
          key={check.importId}
          check={check}
          source={name}
          describeRow={(row) => `row ${row}`}
        />
      ) : null}

      <PlaylistImport />
    </>
  );
}
