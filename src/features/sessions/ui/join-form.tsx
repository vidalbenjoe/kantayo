"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { ApiProblem, send } from "@/shared/client/api";
import { ensureSignedIn } from "@/shared/client/browser-auth";
import type { JoinedSession } from "@/shared/contracts/sessions";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

const savedName = "kantayo.name";

type Code = { kind: "host" | "room"; token: string } | null;

/** The QR code puts its token after "#", which browsers never send to servers. */
function readCode(hash: string): Code {
  const match = /^#([ht])=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!match) return null;
  return { kind: match[1] === "h" ? "host" : "room", token: match[2]! };
}

function onHashChange(changed: () => void) {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

export function JoinForm() {
  const router = useRouter();
  // Only the browser knows these, so the server renders the form without them.
  const hash = useSyncExternalStore(
    onHashChange,
    () => location.hash,
    () => null,
  );
  const [badHash, setBadHash] = useState<string | null>(null);
  const code = hash && hash !== badHash ? readCode(hash) : null;
  const nameInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  // The fields are left to the browser rather than to React state. On a slow
  // phone people start typing before React has loaded, and state would erase it.
  useEffect(() => {
    if (nameInput.current?.value === "") {
      nameInput.current.value = localStorage.getItem(savedName) ?? "";
    }
  }, []);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const displayName = String(fields.get("name")).trim();
    const pin = String(fields.get("pin") ?? "").replace(/\D/g, "");
    if (!displayName) return setProblem("Please enter your name.");
    if (!code && !/^\d{6}$/.test(pin)) {
      return setProblem("The PIN on the TV has six numbers.");
    }
    setBusy(true);
    setProblem("");
    try {
      await ensureSignedIn();
      const { data } = await send<JoinedSession>(
        "POST",
        code?.kind === "host" ? "/sessions/claim-host" : "/sessions/join",
        { displayName, ...(code ? { token: code.token } : { pin }) },
      );
      localStorage.setItem(savedName, displayName);
      // Replaces this address, so the code does not stay in the history.
      router.replace(`/room/${data.sessionId}`);
    } catch (error) {
      setBusy(false);
      if (!(error instanceof ApiProblem)) {
        return setProblem("Could not connect. Please try again.");
      }
      const minutes = Math.ceil((error.retryAfter ?? 0) / 60);
      setProblem(
        error.code === "RATE_LIMITED" && minutes > 0
          ? `Too many tries. Please wait ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`
          : error.message,
      );
      // An old QR code is no use any more. Let them type the PIN instead.
      if (error.code === "INVALID_CODE" && code?.kind === "room") {
        setBadHash(hash);
      }
    }
  }

  return (
    <form onSubmit={join} noValidate className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl font-extrabold">
          {code?.kind === "host" ? "Ikaw ang host!" : "Sali na!"}
        </h1>
        <p className="mt-2 text-lg text-ulap">
          {code?.kind === "host"
            ? "You will control the room from this phone."
            : code
              ? "Tell everyone who you are."
              : "Enter the PIN on the TV and your name."}
        </p>
      </div>
      {code ? null : (
        <TextField
          label="Room PIN"
          name="pin"
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          onInput={(event) => {
            const digits = event.currentTarget.value.replace(/\D/g, "");
            event.currentTarget.value = digits.replace(
              /^(\d{3})(\d{1,3}).*/,
              "$1 $2",
            );
          }}
        />
      )}
      <TextField
        label="Your name"
        name="name"
        hint="Everyone in the room will see it."
        autoComplete="nickname"
        maxLength={24}
        ref={nameInput}
      />
      <p role="alert" className="font-semibold text-gumamela empty:hidden">
        {problem}
      </p>
      <Button type="submit" size="large" disabled={busy || hash === null}>
        {busy
          ? "Joining…"
          : code?.kind === "host"
            ? "Become the host"
            : "Join the room"}
      </Button>
    </form>
  );
}
