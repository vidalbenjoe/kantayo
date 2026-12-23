import type { Metadata } from "next";
import { Search } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { Sheet } from "@/shared/ui/sheet";
import { TextField } from "@/shared/ui/text-field";

export const metadata: Metadata = { title: "Components" };

// Full class names, so Tailwind can find them.
const colours = [
  ["gabi", "bg-gabi"],
  ["gabi-surface", "bg-gabi-surface"],
  ["gabi-raised", "bg-gabi-raised"],
  ["line", "bg-line"],
  ["ulap", "bg-ulap"],
  ["kapis", "bg-kapis"],
  ["mangga", "bg-mangga"],
  ["gumamela", "bg-gumamela"],
  ["dagat", "bg-dagat"],
] as const;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function ComponentsPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-12 p-6 pb-24">
      <h1 className="font-display text-4xl font-extrabold">Components</h1>

      <Section title="Colour">
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {colours.map(([name, background]) => (
            <li key={name} className="text-sm text-ulap">
              <div
                className={`mb-2 h-16 rounded-pane border border-line ${background}`}
              />
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <p className="font-display text-4xl font-bold">
          Ikaw na! Ñ ñ ₱ “Kanta”
        </p>
        <p className="text-lg">
          Tita Baby reserved a song. Ñ ñ ₱ “Kanta” 0123456789
        </p>
        <p className="text-ulap">Secondary text sits quietly below.</p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-4">
          <Button>Reserve</Button>
          <Button variant="secondary">Play next</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="danger">End session</Button>
          <Button disabled>Locked</Button>
          <Button size="large">Start karaoke</Button>
          <Button variant="secondary" size="icon" aria-label="Search songs">
            <Search aria-hidden />
          </Button>
        </div>
      </Section>

      <Section title="Fields">
        <TextField label="Your name" hint="Everyone in the room will see it." />
        <TextField
          label="Room PIN"
          inputMode="numeric"
          defaultValue="12"
          error="The PIN has six numbers."
        />
      </Section>

      <Section title="Cards">
        <div className="grid gap-3 sm:grid-cols-2">
          <Card>
            <p className="font-semibold">10023 · Sample song</p>
            <p className="text-ulap">Sample artist</p>
          </Card>
          <Card lit>
            <p className="font-semibold">10024 · Reserved song</p>
            <p className="text-ulap">4th in line</p>
          </Card>
        </div>
      </Section>

      <Section title="Sheet">
        <div>
          <Sheet
            trigger={<Button variant="secondary">Open room settings</Button>}
            title="Room settings"
            description="Only the host sees this."
          >
            <Button>Lock reservations</Button>
          </Sheet>
        </div>
      </Section>
    </main>
  );
}
