"use client";

import { useEffect, useState } from "react";
import { get, patch } from "@/shared/client/api";
import type { Settings } from "@/shared/contracts/admin";
import { SwitchField } from "@/shared/ui/switch-field";
import { explain } from "./explain";
import { Choice, Problem } from "./fields";
import { useMe } from "./gate";
import { useTask } from "./use-task";

/** Kantayo stops here, a little before Google does. */
const searchesPerDay = 95;

export function SettingsPage() {
  const { role } = useMe();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [failure, setFailure] = useState("");
  const { busy, problem, run } = useTask();
  const isLocked = busy || role !== "admin";

  useEffect(() => {
    let current = true;
    get<Settings>("/admin/settings").then(
      ({ data }) => current && setSettings(data),
      (error: unknown) => current && setFailure(explain(error)),
    );
    return () => {
      current = false;
    };
  }, []);

  const change = (changes: Partial<Settings>) =>
    void run(async () => {
      const { data } = await patch<Settings>("/admin/settings", changes);
      setSettings(data);
    });

  if (!settings) {
    return failure ? (
      <Problem>{failure}</Problem>
    ) : (
      <p role="status">Loading the settings…</p>
    );
  }
  const { lastCleanUp } = settings;
  return (
    <>
      <h1 className="font-display text-4xl font-extrabold">Settings</h1>
      {role === "admin" ? (
        <p className="text-ulap">Every change applies at once.</p>
      ) : (
        <p>You can look at these. Only a full admin can change them.</p>
      )}
      <Problem>{problem}</Problem>
      <section
        aria-labelledby="rooms"
        className="flex max-w-2xl flex-col gap-5"
      >
        <h2 id="rooms" className="font-display text-2xl font-bold">
          Rooms
        </h2>
        <SwitchField
          label="Allow new rooms"
          hint="Switch this off before maintenance. Open rooms go on."
          checked={settings.newRoomsAllowed}
          disabled={isLocked}
          onChange={(newRoomsAllowed) => change({ newRoomsAllowed })}
        />
        <Choice
          label="Songs each guest can have waiting"
          hint="For new rooms. Hosts can change it for their own."
          value={settings.songsPerGuest}
          disabled={isLocked}
          onChange={(event) =>
            change({ songsPerGuest: Number(event.target.value) })
          }
        >
          {[1, 2, 3, 4, 5, 10].map((count) => (
            <option key={count}>{count}</option>
          ))}
        </Choice>
        <SwitchField
          label="Allow the same song twice"
          hint="For new rooms. Hosts can change it for their own."
          checked={settings.allowDuplicateSongs}
          disabled={isLocked}
          onChange={(allowDuplicateSongs) => change({ allowDuplicateSongs })}
        />
      </section>
      <section
        aria-labelledby="youtube"
        className="flex max-w-2xl flex-col gap-5"
      >
        <h2 id="youtube" className="font-display text-2xl font-bold">
          YouTube
        </h2>
        <SwitchField
          label="Songs from YouTube"
          hint="Off hides them everywhere. They must be off, or free for everyone, before anything is sold."
          checked={settings.youtubeEnabled}
          disabled={isLocked}
          onChange={(youtubeEnabled) => change({ youtubeEnabled })}
        />
        <p className="text-ulap">
          New searches today: {settings.youtubeSearchesToday} of{" "}
          {searchesPerDay}. The count starts again at midnight in California.
        </p>
      </section>
      <section
        aria-labelledby="clean"
        className="flex max-w-prose flex-col gap-3"
      >
        <h2 id="clean" className="font-display text-2xl font-bold">
          Daily clean-up
        </h2>
        <p className="text-ulap">
          Removes the names of singers after 30 days, and browsers that were not
          used for 60 days. Songs in the songbook, admins and the numbers in
          reports are never touched.
        </p>
        <p>
          {lastCleanUp
            ? `Last run ${new Date(lastCleanUp.at).toLocaleString()}: ${lastCleanUp.members} people from old rooms, ${lastCleanUp.singerNames} names in the history, ${lastCleanUp.anonymousUsers} unused browsers and ${lastCleanUp.youtubeSongs} unused YouTube songs removed.`
            : "It has not run yet. It runs every night at 4:15 in the Philippines, while the database is on."}
        </p>
      </section>
    </>
  );
}
