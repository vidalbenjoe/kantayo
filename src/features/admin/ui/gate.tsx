"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { getAdminAuth } from "@/shared/client/admin-auth";
import { get } from "@/shared/client/api";
import type { AdminMe } from "@/shared/contracts/admin";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";
import { explain } from "./explain";
import { Shell } from "./shell";

type Step =
  | { name: "loading" }
  | { name: "password" }
  /** First time: connect an authenticator app. */
  | { name: "enroll"; factorId: string; picture: string; secret: string }
  | { name: "code"; factorId: string }
  | { name: "problem"; message: string }
  | { name: "in"; me: AdminMe };

const MeContext = createContext<AdminMe | null>(null);
export const useMe = () => useContext(MeContext)!;

/** Finds out which step of signing in comes next. */
async function findStep(): Promise<Step> {
  const auth = getAdminAuth();
  const { data } = await auth.getSession();
  if (!data.session) return { name: "password" };
  const level = await auth.mfa.getAuthenticatorAssuranceLevel();
  if (level.data?.currentLevel === "aal2") {
    const answer = await get<AdminMe>("/admin/me");
    return { name: "in", me: answer.data };
  }
  const factors = await auth.mfa.listFactors();
  if (factors.error) throw factors.error;
  const [ready] = factors.data.totp;
  if (ready) return { name: "code", factorId: ready.id };
  // Left over from an attempt that was not finished. Its secret is gone.
  for (const old of factors.data.all) {
    await auth.mfa.unenroll({ factorId: old.id });
  }
  const added = await auth.mfa.enroll({
    factorType: "totp",
    issuer: "Kantayo",
  });
  if (added.error) throw added.error;
  return {
    name: "enroll",
    factorId: added.data.id,
    picture: added.data.totp.qr_code,
    secret: added.data.totp.secret,
  };
}

/** Lets only admins through, after a password and a code from their phone. */
export function AdminGate({ children }: { children: ReactNode }) {
  const [step, setStep] = useState<Step>({ name: "loading" });
  const [attempt, setAttempt] = useState(0);
  const goOn = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let current = true;
    findStep().then(
      (next) => current && setStep(next),
      (error: unknown) =>
        current && setStep({ name: "problem", message: explain(error) }),
    );
    return () => {
      current = false;
    };
  }, [attempt]);

  async function signOut() {
    // Only here. Other places where this person is signed in stay as they are.
    await getAdminAuth().signOut({ scope: "local" });
    setStep({ name: "password" });
  }

  if (step.name === "in") {
    return (
      <MeContext value={step.me}>
        <Shell signOut={signOut}>{children}</Shell>
      </MeContext>
    );
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <h1 className="font-display text-4xl font-extrabold">Kantayo admin</h1>
      {step.name === "loading" ? (
        <p role="status" className="text-ulap">
          Checking who you are…
        </p>
      ) : step.name === "password" ? (
        <PasswordForm onDone={goOn} />
      ) : step.name === "problem" ? (
        <>
          <p role="alert" className="font-semibold text-gumamela">
            {step.message}
          </p>
          <Button onClick={goOn}>Try again</Button>
          <Button variant="ghost" onClick={signOut}>
            Sign in with another account
          </Button>
        </>
      ) : (
        <CodeForm key={step.factorId} step={step} onDone={goOn} />
      )}
    </main>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setProblem("");
    const { error } = await getAdminAuth().signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (error) {
      setProblem(
        error.status === 400
          ? "The email address or password is not right."
          : explain(error),
      );
    } else onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="username"
        required
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={problem}
      />
      <Button type="submit" size="large" disabled={busy}>
        Sign in
      </Button>
    </form>
  );
}

function CodeForm({
  step,
  onDone,
}: {
  step: Extract<Step, { name: "enroll" | "code" }>;
  onDone: () => void;
}) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code"));
    setBusy(true);
    setProblem("");
    const { error } = await getAdminAuth().mfa.challengeAndVerify({
      factorId: step.factorId,
      code: code.replace(/\s/g, ""),
    });
    setBusy(false);
    if (error) setProblem("That code does not work. Try the newest one.");
    else onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {step.name === "enroll" ? (
        <>
          <p>
            Protect this account with a second step. Scan the code with an
            authenticator app on your phone, such as Google Authenticator.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- made on the spot, there is nothing to optimise */}
          <img
            src={step.picture}
            alt="QR code for your authenticator app"
            className="bg-white mx-auto w-56 rounded-pane p-3"
          />
          <p className="text-sm break-all text-ulap">
            Or type this key into the app: {step.secret}
          </p>
        </>
      ) : (
        <p>Open your authenticator app and type the code for Kantayo.</p>
      )}
      <TextField
        label="Six-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        error={problem}
      />
      <Button type="submit" size="large" disabled={busy}>
        Continue
      </Button>
    </form>
  );
}
