"use client";

import { Button } from "@/shared/ui/button";

/** When a page itself breaks. Rooms are kept on the server, so nothing is lost. */
export default function ErrorPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="font-display text-4xl font-extrabold">Teka muna…</h1>
      <p className="text-lg text-ulap">
        Something went wrong on this page. Your room and your songs are safe.
      </p>
      <Button size="large" onClick={() => location.reload()}>
        Load the page again
      </Button>
    </main>
  );
}
