import type { PlayableDescriptor } from "@/shared/contracts/player";

/**
 * Plays one kind of media. The controller knows only this, so files, YouTube
 * and later native lyrics all behave the same to the rest of Kantayo.
 */
export type EngineEvent =
  | { type: "playing" }
  | { type: "paused" }
  /** Waiting for data. */
  | { type: "buffering" }
  /** The browser wants somebody to press something first. */
  | { type: "blocked" }
  | { type: "ended" }
  | { type: "error" };

export type PlaybackEngine = {
  readonly capabilities: { volume: boolean };
  /** Resolves when playing can start, and rejects when it cannot. */
  load: (startMs: number) => Promise<void>;
  play: () => void;
  pause: () => void;
  seek: (positionMs: number) => void;
  setVolume: (volume: number, muted: boolean) => void;
  getPositionMs: () => number;
  dispose: () => void;
};

export type CreateEngine = (
  media: PlayableDescriptor,
  onEvent: (event: EngineEvent) => void,
) => PlaybackEngine;
