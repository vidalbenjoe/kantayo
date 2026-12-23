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
          building it.
        </p>
      </div>
    </main>
  );
}
