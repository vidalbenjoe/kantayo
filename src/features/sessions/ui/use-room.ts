"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiProblem, get, send } from "@/shared/client/api";
import { roomPorts } from "@/shared/client/room-ports";
import type { RoomCode, SessionSnapshot } from "@/shared/contracts/sessions";
import {
  createRoomSync,
  type Connection,
  type RoomSync,
} from "../domain/room-sync";

type RoomView = {
  snapshot: SessionSnapshot | null;
  connection: Connection;
  /** Why this device is no longer in the room. */
  gone: string | null;
};

/** One room, kept up to date for as long as the page is open. */
export function useRoom(sessionId: string) {
  const [view, setView] = useState<RoomView>({
    snapshot: null,
    connection: "live",
    gone: null,
  });
  const [problem, setProblem] = useState("");
  const sync = useRef<RoomSync | null>(null);

  useEffect(() => {
    const room = createRoomSync(roomPorts(sessionId, "person"), {
      heartbeatMs: 60_000,
      onChange: (state, connection) =>
        setView({ snapshot: state?.snapshot ?? null, connection, gone: null }),
      onGone: (error) =>
        setView((before) => ({ ...before, gone: (error as Error).message })),
    });
    sync.current = room;
    room.start();

    const onVisible = () => room.setVisible(!document.hidden);
    const onOnline = () => room.setOnline(true);
    const onOffline = () => room.setOnline(false);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      room.stop();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [sessionId]);

  /** Sends a room command and waits until its result shows. True if it worked. */
  const act = useCallback(
    async (method: string, path: string, body?: object) => {
      setProblem("");
      try {
        const answer = await send(
          method,
          `/sessions/${sessionId}${path}`,
          body,
        );
        await sync.current?.catchUp(answer.revision);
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
    [sessionId],
  );

  const dismissProblem = useCallback(() => setProblem(""), []);
  return { ...view, problem, dismissProblem, act };
}

export type RoomActions = ReturnType<typeof useRoom>["act"];

/** The PIN, fetched again whenever it changes. Only hosts may read it. */
export function useRoomCode(sessionId: string, codeVersion: number) {
  const [code, setCode] = useState<RoomCode | null>(null);

  useEffect(() => {
    let current = true;
    let retry: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const { data } = await get<RoomCode>(`/sessions/${sessionId}/pairing`);
        if (current) setCode(data);
      } catch {
        if (current) retry = setTimeout(load, 5000);
      }
    }
    void load();
    return () => {
      current = false;
      clearTimeout(retry);
    };
  }, [sessionId, codeVersion]);

  return code;
}
