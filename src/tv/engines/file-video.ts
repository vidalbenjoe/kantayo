import type { CreateEngine } from "@/features/playback/domain/engine";
import { playFile } from "./media-element";

/** MP4 and WebM files with the lyrics in the picture. */
export const createFileVideoEngine =
  (stage: HTMLElement): CreateEngine =>
  (media, onEvent) => {
    if (media.kind !== "file-video") throw new Error("Not a video file");
    return playFile(stage, media.url, onEvent);
  };
