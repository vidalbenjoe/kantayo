import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { robots: { index: false } };

/** Internal pages. Set HIDE_DEV_PAGES=1 when building for production. */
export default function DevLayout({ children }: LayoutProps<"/dev">) {
  if (process.env.HIDE_DEV_PAGES === "1") notFound();
  return children;
}
