"use client";

import { useEffect, useState } from "react";
import { get } from "@/shared/client/api";
import type { HistoryPage, Report, UsageRow } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { TextField } from "@/shared/ui/text-field";
import { daysBefore, toBins, today, usageCsv } from "../domain/report";
import { DayChart } from "./day-chart";
import { explain } from "./explain";
import { Choice, Problem } from "./fields";
import { useTask } from "./use-task";

const periods = {
  7: "Last 7 days",
  30: "Last 30 days",
  90: "Last 90 days",
  365: "Last 365 days",
};
const endings: Record<HistoryPage["songs"][number]["status"], string> = {
  completed: "Sung to the end",
  skipped: "Skipped",
  failed: "Could not be played",
  ended: "Cut off when the room ended",
};
const number = new Intl.NumberFormat("en");

export function ReportsPage() {
  const [to, setTo] = useState(today);
  const [from, setFrom] = useState(() => daysBefore(today(), 30));
  const [loaded, setLoaded] = useState<{
    query: string;
    report: Report;
  } | null>(null);
  const [failure, setFailure] = useState("");
  const { busy, problem, run } = useTask();
  const query = `from=${from}&to=${to}`;
  const preset =
    to === today()
      ? Object.keys(periods).find((n) => daysBefore(to, Number(n)) === from)
      : undefined;

  useEffect(() => {
    let current = true;
    get<Report>(`/admin/reports/songs?${query}`).then(
      ({ data }) => {
        if (!current) return;
        setLoaded({ query, report: data });
        setFailure("");
      },
      (error: unknown) => current && setFailure(explain(error)),
    );
    return () => {
      current = false;
    };
  }, [query]);

  const download = () =>
    run(async () => {
      const { data } = await get<{ rows: UsageRow[] }>(
        `/admin/reports/usage?${query}`,
      );
      const address = URL.createObjectURL(
        new Blob([usageCsv(data.rows)], { type: "text/csv" }),
      );
      const link = document.createElement("a");
      link.href = address;
      link.download = `kantayo-songs-${from}-to-${to}.csv`;
      link.click();
      URL.revokeObjectURL(address);
    });

  const report = loaded?.query === query ? loaded.report : null;
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">Reports</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Choice
          label="Period"
          value={preset ?? ""}
          onChange={(event) => {
            const now = today();
            setTo(now);
            setFrom(daysBefore(now, Number(event.target.value)));
          }}
        >
          {preset ? null : <option value="">Chosen days</option>}
          {Object.entries(periods).map(([days, name]) => (
            <option key={days} value={days}>
              {name}
            </option>
          ))}
        </Choice>
        <TextField
          label="From"
          type="date"
          value={from}
          max={to}
          onChange={(event) =>
            event.target.value && setFrom(event.target.value)
          }
        />
        <TextField
          label="To"
          type="date"
          value={to}
          min={from}
          onChange={(event) => event.target.value && setTo(event.target.value)}
        />
      </div>
      <Problem>{failure}</Problem>
      {!report ? (
        failure ? null : (
          <p role="status">Counting…</p>
        )
      ) : report.totals.started === 0 ? (
        <p role="status" className="text-ulap">
          Nobody sang in these days.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["Songs started", report.totals.started],
              ["Sung to the end", report.totals.completed],
              ["Could not be played", report.totals.failed],
              ["Rooms opened", report.rooms],
            ].map(([name, value]) => (
              <Card key={name} className="flex flex-col-reverse justify-end">
                <dt className="text-ulap">{name}</dt>
                <dd className="font-display text-4xl font-extrabold">
                  {number.format(value as number)}
                </dd>
              </Card>
            ))}
          </dl>
          <DayChart bins={toBins(report.days, from, to)} />

          <section aria-labelledby="popular" className="flex flex-col gap-3">
            <h2 id="popular" className="font-display text-2xl font-bold">
              Most sung
            </h2>
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="group"
              aria-label="Most sung songs"
            >
              <table className="w-full text-left">
                <thead className="text-ulap">
                  <tr className="border-b border-line">
                    <th className="py-2 pr-4 font-semibold">Song</th>
                    <th className="pr-4 text-right font-semibold">Started</th>
                    <th className="pr-4 text-right font-semibold">
                      To the end
                    </th>
                    <th className="text-right font-semibold">Failed</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {report.songs.map((song) => (
                    <tr key={song.id} className="border-b border-gabi-raised">
                      <td className="py-2 pr-4">
                        <span className="font-semibold">{song.title}</span>
                        <span className="block text-ulap">{song.artist}</span>
                      </td>
                      <td className="pr-4 text-right">{song.started}</td>
                      <td className="pr-4 text-right">{song.completed}</td>
                      <td className="text-right">{song.failed || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.songs.length === 50 ? (
              <p className="text-ulap">
                The 50 most sung. The file below has all of them.
              </p>
            ) : null}
          </section>

          <section aria-labelledby="export" className="flex flex-col gap-3">
            <h2 id="export" className="font-display text-2xl font-bold">
              For licensors
            </h2>
            <p className="max-w-prose text-ulap">
              Every song of these days with its permission, as a spreadsheet. It
              names no singers. The minutes are what TVs reported, and are
              missing for songs that a TV did not finish reporting.
            </p>
            <Button
              variant="secondary"
              className="self-start"
              disabled={busy}
              onClick={download}
            >
              Download the list
            </Button>
            <Problem>{problem}</Problem>
          </section>
          <History key={query} query={query} />
        </>
      )}
    </>
  );
}

function History({ query }: { query: string }) {
  const [page, setPage] = useState<HistoryPage | null>(null);
  const { busy, problem, run } = useTask();
  const load = () =>
    run(async () => {
      const cursor = page?.nextCursor ? `&cursor=${page.nextCursor}` : "";
      const { data } = await get<HistoryPage>(
        `/admin/reports/history?${query}${cursor}`,
      );
      setPage((before) => ({
        ...data,
        songs: [...(before?.songs ?? []), ...data.songs],
      }));
    });
  return (
    <section aria-labelledby="history" className="flex flex-col gap-3">
      <h2 id="history" className="font-display text-2xl font-bold">
        Song by song
      </h2>
      {page ? (
        <ul className="flex flex-col">
          {page.songs.map((song) => (
            <li
              key={song.id}
              className="flex flex-wrap justify-between gap-x-6 border-b border-gabi-raised py-2"
            >
              <span className="min-w-0">
                <span className="font-semibold">{song.title}</span>{" "}
                <span className="text-ulap">{song.artist}</span>
              </span>
              <span className="text-ulap">
                {endings[song.status]} ·{" "}
                {new Date(song.at).toLocaleString("en", {
                  timeZone: "Asia/Manila",
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {!page || page.nextCursor ? (
        <Button
          variant="secondary"
          className="self-start"
          disabled={busy}
          onClick={load}
        >
          {page ? "Show more" : "Show every song"}
        </Button>
      ) : null}
      <Problem>{problem}</Problem>
    </section>
  );
}
