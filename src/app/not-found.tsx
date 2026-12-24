import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="font-display text-4xl font-extrabold">
        Wala rito ang hinahanap mo.
      </h1>
      <p className="text-lg text-ulap">
        This page does not exist. To join a room, scan the code on the TV or
        type its PIN.
      </p>
      <Link
        href="/join"
        className="flex min-h-14 items-center justify-center rounded-pane bg-mangga text-lg font-semibold text-gabi"
      >
        Join a room
      </Link>
      <Link
        href="/"
        className="flex min-h-12 items-center justify-center font-semibold underline underline-offset-4"
      >
        About Kantayo
      </Link>
    </main>
  );
}
