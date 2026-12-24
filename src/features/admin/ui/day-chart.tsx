"use client";

import { niceTop, type Bin } from "../domain/report";

const name = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
const period = ({ from, to }: Bin) =>
  from === to ? name(from) : `${name(from)} to ${name(to)}`;
const songs = (count: number) => (count === 1 ? "1 song" : `${count} songs`);

/** Songs over time. One series, so one colour and no legend. */
export function DayChart({ bins }: { bins: Bin[] }) {
  const top = niceTop(Math.max(...bins.map(({ started }) => started)));
  const isWeekly = bins.some(({ from, to }) => from !== to);
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="font-display text-2xl font-bold">
        Songs per {isWeekly ? "week" : "day"}
      </figcaption>
      <div aria-hidden className="grid grid-cols-[auto_1fr] gap-x-3">
        <div className="flex h-48 flex-col justify-between text-right text-sm text-ulap tabular-nums">
          <span>{top}</span>
          <span>0</span>
        </div>
        <div className="flex h-48 items-stretch gap-0.5 border-t border-b border-t-gabi-raised border-b-line">
          {bins.map((bin, index) => (
            // The whole column reacts, as a low bar is hard to hit.
            <div
              key={bin.from}
              className="group relative flex min-w-0 flex-1 items-end justify-center hover:bg-gabi-raised"
            >
              <div
                className="w-full max-w-6 rounded-t-[4px] bg-mangga"
                style={{ height: `${(bin.started / top) * 100}%` }}
              />
              <p
                className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-pane border border-line bg-gabi-raised px-3 py-1 text-sm whitespace-nowrap group-hover:block ${index < bins.length / 2 ? "left-0" : "right-0"}`}
              >
                <span className="font-semibold">{songs(bin.started)}</span>{" "}
                <span className="text-ulap">{period(bin)}</span>
              </p>
            </div>
          ))}
        </div>
        <div className="col-start-2 flex justify-between pt-1 text-sm text-ulap">
          <span>{name(bins[0]!.from)}</span>
          <span>{name(bins[bins.length - 1]!.to)}</span>
        </div>
      </div>
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center underline underline-offset-4">
          Show as a table
        </summary>
        <table className="text-left">
          <thead className="text-ulap">
            <tr>
              <th className="pr-8 font-semibold">When</th>
              <th className="font-semibold">Songs</th>
            </tr>
          </thead>
          <tbody>
            {bins
              .filter(({ started }) => started)
              .map((bin) => (
                <tr key={bin.from}>
                  <td className="pr-8">{period(bin)}</td>
                  <td className="tabular-nums">{bin.started}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
