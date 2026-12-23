"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiProblem, get, isGone, send } from "@/shared/client/api";
import type { RoomCode, SessionSnapshot } from "@/shared/contracts/sessions";

const pollEveryMs = 4000;

type RoomState = {
  snapshot: SessionSnapshot | null;
  /** Only hosts receive this. */
  code: RoomCode | null;
  connected: boolean;
  /** Why this device is no longer in the room. */
  gone: string | null;
};

/**
 * Keeps one room up to date by asking regularly. Phase 3 adds live updates and
 * keeps this as the fallback.
 */
export function useRoom(sessionId: string) {
  const [state, setState] = useState<RoomState>({
    snapshot: null,
    code: null,
    connected: true,
    gone: null,
  });
  const [problem, setProblem] = useState("");
  const codeRevision = useRef(-1);

  const refresh = useCallback(async () => {
    try {
      const path = `/sessions/${sessionId}`;
      const { data, revision } = await get<SessionSnapshot>(`${path}/snapshot`);
      const isHost = data.me.role === "host";
      const code =
        isHost && codeRevision.current !== revision
          ? (await get<RoomCode>(`${path}/pairing`)).data
          : undefined;
      codeRevision.current = isHost ? revision : -1;
      setState((before) => ({
        snapshot: data,
        code: isHost ? (code ?? before.code) : null,
        connected: true,
        gone: null,
      }));
    } catch (error) {
      if (error instanceof ApiProblem && isGone(error.code)) {
        setState((before) => ({ ...before, gone: error.message }));
      } else {
        setState((before) => ({ ...before, connected: false }));
      }
    }
  }, [sessionId]);

  const { gone } = state;
  useEffect(() => {
    if (gone) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    async function check() {
      clearTimeout(timer);
      if (!document.hidden) await refresh();
      if (!stopped) timer = setTimeout(check, pollEveryMs);
    }
    // Phones pause hidden pages, so catch up as soon as this one is back.
    const onVisible = () => void (document.hidden || check());
    void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, gone]);

  /** Sends a room command and shows the result. True when it worked. */
  const act = useCallback(
    async (method: string, path: string, body?: object) => {
      setProblem("");
      try {
        await send(method, `/sessions/${sessionId}${path}`, body);
        await refresh();
        return true;
      } catch (error) {
        setProblem(
          error instanceof ApiProblem
            ? error.message
            : "Something went wrong. Please try again.",
        );
        return false;
      }
    },
    [sessionId, refresh],
  );

  return { ...state, problem, act };
}

export type RoomActions = ReturnType<typeof useRoom>["act"];
