import Link from "next/link";
import { cn } from "@/shared/lib/cn";

// Placeholder until the landing page in Phase 8.
const litPanes = new Set([3, 8, 9, 14, 17]);

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-10 p-6">
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: 18 }, (_, pane) => (
          <div
            key={pane}
            className={cn(
              "aspect-square rounded-pane border",
              litPanes.has(pane)
                ? "border-mangga bg-mangga"
                : "border-gabi-raised bg-gabi-surface",
            )}
          />
        ))}
      </div>
      <div>
        <h1 className="font-display text-6xl font-extrabold tracking-tight">
          Kantayo
        </h1>
        <p className="mt-3 text-2xl text-mangga">Kanta tayo, kahit saan.</p>
        <p className="mt-6 max-w-prose text-lg text-ulap">
          Karaoke on your TV, with every phone as the songbook. We are still
          building it, so songs can be reserved but not played yet.
        </p>
        <div className="mt-8 flex flex-wrap gap-4">
          {/* A plain link: the TV page is a separate app. */}
          <a
            href="/tv"
            className="flex min-h-14 items-center rounded-pane bg-mangga px-7 text-lg font-semibold text-gabi hover:bg-mangga-hover"
          >
            Start on this screen
          </a>
          <Link
            href="/join"
            className="flex min-h-14 items-center rounded-pane border border-line bg-gabi-raised px-7 text-lg font-semibold hover:border-kapis"
          >
            Join a room
          </Link>
        </div>
      </div>
    </main>
  );
}
