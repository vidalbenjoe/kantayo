import type { Metadata } from "next";
import { JoinForm } from "@/features/sessions";

export const metadata: Metadata = {
  title: "Join a room",
  robots: { index: false },
};

export default function JoinPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-6">
      <JoinForm />
    </main>
  );
}
