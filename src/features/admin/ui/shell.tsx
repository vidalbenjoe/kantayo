"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";

const pages = [
  ["/admin", "Songs"],
  ["/admin/rights", "Rights"],
  ["/admin/import", "Import"],
  ["/admin/reports", "Reports"],
  ["/admin/rooms", "Rooms"],
  ["/admin/settings", "Settings"],
] as const;

export function Shell({
  children,
  signOut,
}: {
  children: ReactNode;
  signOut: () => void;
}) {
  const path = usePathname();
  const isOpen = (href: string) =>
    href === "/admin"
      ? path === href || path.startsWith("/admin/songs")
      : path.startsWith(href);
  return (
    <div className="mx-auto max-w-5xl px-6 pb-16">
      <header className="flex flex-wrap items-center gap-x-6 border-b border-gabi-raised py-3">
        <p className="font-display text-2xl font-extrabold">Kantayo admin</p>
        <nav aria-label="Admin" className="flex flex-1 flex-wrap gap-1">
          {pages.map(([href, name]) => (
            <Link
              key={href}
              href={href}
              aria-current={isOpen(href) ? "page" : undefined}
              className={cn(
                "flex min-h-12 items-center border-b-4 border-transparent px-3 font-semibold text-ulap",
                isOpen(href) && "border-mangga text-kapis",
              )}
            >
              {name}
            </Link>
          ))}
        </nav>
        <Button variant="ghost" onClick={signOut}>
          Sign out
        </Button>
      </header>
      <main className="flex flex-col gap-8 pt-8">{children}</main>
    </div>
  );
}
