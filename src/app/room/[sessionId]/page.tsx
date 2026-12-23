import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomLoading } from "@/features/sessions";
import { Room } from "./room";

export const metadata: Metadata = { title: "Room", robots: { index: false } };

export default function RoomPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-xl p-6 pb-16">
      <Suspense fallback={<RoomLoading />}>
        <Room />
      </Suspense>
    </main>
  );
}
