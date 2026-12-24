"use client";

import { useCallback, useState } from "react";
import { explain } from "./explain";

/** Runs one thing at a time, and keeps what went wrong for showing. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const run = useCallback(async (task: () => Promise<unknown>) => {
    setBusy(true);
    setProblem("");
    try {
      await task();
      return true;
    } catch (error) {
      setProblem(explain(error));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, problem, run };
}
