import type { Metadata } from "next";
import { Suspense } from "react";
import { SongBrowser } from "@/features/catalog";
import { RoomLoading, RoomScreen } from "@/features/sessions";

export const metadata: Metadata = { title: "Room", robots: { index: false } };

export default function RoomPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-xl p-6 pb-16">
      <Suspense fallback={<RoomLoading />}>
        <RoomScreen songs={<SongBrowser />} />
      </Suspense>
    </main>
  );
}
