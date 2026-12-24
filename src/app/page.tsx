import type { Metadata } from "next";
import Link from "next/link";
import { Stage } from "./stage";

export const metadata: Metadata = {
  title: { absolute: "Kantayo · Karaoke on your TV, songbook on your phone" },
};

const steps = [
  [
    "Open Kantayo on the TV",
    "Use the TV's own browser, or a laptop with an HDMI cable. Press Start karaoke.",
  ],
  [
    "Everyone scans the code",
    "Phones join with just a name. Nobody installs an app or makes an account.",
  ],
  [
    "Reserve, then sing",
    "Songs play one after another by themselves. The TV calls the next singer.",
  ],
] as const;

const features = [
  [
    "One queue for the whole room",
    "Everyone sees who sings now and who is next, the moment it changes.",
  ],
  [
    "Lyrics you can read from the sofa",
    "Words fill with colour as they are sung. Make them larger, or shift them for speakers that lag.",
  ],
  [
    "The host's phone is the remote",
    "Pause, skip, change the volume or move a song up. Lock the room when it is full.",
  ],
  [
    "Search the way you remember",
    "By title, artist or song number. Small spelling mistakes are fine.",
  ],
  [
    "Songs from YouTube too",
    "Search YouTube or paste a link, and the video joins the same queue.",
  ],
  [
    "Made for ordinary TVs",
    "Works on many smart TVs from about 2019, with arrow keys or a pointer.",
  ],
] as const;

const primary =
  "flex min-h-14 items-center justify-center rounded-pane bg-mangga px-7 text-lg font-semibold text-gabi hover:bg-mangga-hover";
const secondary =
  "flex min-h-14 items-center justify-center rounded-pane border border-line bg-gabi-raised px-7 text-lg font-semibold hover:border-kapis";

export default function HomePage() {
  return (
    <div className="overflow-x-clip">
      <main>
        <section className="mx-auto grid min-h-[min(100dvh,56rem)] max-w-7xl items-center gap-12 px-6 py-12 lg:grid-cols-[5fr_6fr] lg:px-10">
          <div>
            <h1 className="font-display text-6xl leading-none font-extrabold tracking-tight sm:text-7xl">
              Kantayo
            </h1>
            <p className="mt-3 text-ulap">Developed by Benjoe Vidal</p>
            <p className="mt-4 text-2xl text-mangga">Kanta tayo, kahit saan.</p>
            <p className="mt-6 max-w-prose text-xl">
              Videoke night on the TV you already have. Every phone in the room
              is a songbook.
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              {/* A plain link: the TV page is a separate app. */}
              <a href="/tv" className={primary}>
                Start karaoke
              </a>
              <Link href="/join" className={secondary}>
                Join a room
              </Link>
            </div>
            <p className="mt-4 max-w-prose text-ulap">
              Start on the screen everyone will watch. Join on your phone.
            </p>
          </div>
          <Stage />
        </section>

        <section
          aria-labelledby="how"
          className="border-y border-gabi-raised bg-gabi-surface"
        >
          <div className="mx-auto max-w-7xl px-6 py-16 lg:px-10">
            <h2 id="how" className="font-display text-4xl font-extrabold">
              Three steps to the first song
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3">
              {steps.map(([title, text], index) => (
                <li key={title} className="flex gap-5 md:flex-col">
                  <span
                    aria-hidden
                    className="grid size-12 shrink-0 place-items-center rounded-pane bg-mangga font-display text-2xl font-extrabold text-gabi"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-xl font-bold">{title}</h3>
                    <p className="mt-2 max-w-prose text-ulap">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          aria-labelledby="features"
          className="mx-auto max-w-7xl px-6 py-16 lg:px-10"
        >
          <h2 id="features" className="font-display text-4xl font-extrabold">
            Made for a full sala
          </h2>
          <dl className="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {features.map(([title, text]) => (
              <div key={title} className="border-t border-line pt-4">
                <dt className="text-xl font-bold">{title}</dt>
                <dd className="mt-2 max-w-prose text-ulap">{text}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-12 max-w-prose rounded-pane border border-gabi-raised p-4">
            Kantayo is being tested and is free for now. The songbook holds only
            a few sample songs, so most songs come from YouTube.
          </p>
        </section>
      </main>

      <footer className="border-t border-gabi-raised">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 text-ulap sm:flex-row sm:items-center sm:justify-between lg:px-10">
          <p>Kantayo by StrataLabs Technologies</p>
          <nav aria-label="Policies" className="flex flex-wrap gap-x-6">
            {[
              ["/terms", "Terms"],
              ["/privacy", "Privacy"],
              ["/content-policy", "Songs and content"],
            ].map(([href, name]) => (
              <Link
                key={href}
                href={href!}
                className="flex min-h-12 items-center underline underline-offset-4 hover:text-kapis"
              >
                {name}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
