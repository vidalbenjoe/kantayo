import Link from "next/link";
import type { ReactNode } from "react";

/** The frame of the terms, privacy and content pages. */
export function Policy({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-12 text-lg [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-4 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-6">
      <Link href="/" className="flex min-h-12 items-center">
        Kantayo
      </Link>
      <h1 className="font-display text-5xl font-extrabold">{title}</h1>
      <p className="rounded-pane border border-mangga p-4">
        This is a draft for the test version of Kantayo. A lawyer has not
        reviewed it yet. The final text, with a way to contact us, will be here
        before Kantayo opens to the public.
      </p>
      {children}
    </main>
  );
}
