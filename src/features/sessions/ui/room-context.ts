"use client";

import { createContext, useContext } from "react";
import type { SessionSnapshot } from "@/shared/contracts/sessions";
import type { RoomActions } from "./use-room";

export type RoomTab = "songs" | "queue" | "mine" | "room";
type OpenRoom = {
  snapshot: SessionSnapshot;
  act: RoomActions;
  openTab: (tab: RoomTab) => void;
};

export const RoomContext = createContext<OpenRoom | null>(null);

/** The room this page is in, for parts that other features add to it. */
export function useOpenRoom() {
  const room = useContext(RoomContext);
  if (!room) throw new Error("useOpenRoom works only inside RoomScreen");
  return room;
}
