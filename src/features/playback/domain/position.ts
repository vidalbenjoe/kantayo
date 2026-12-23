import type { PlaybackState } from "@/shared/contracts/queue";

/** Where the song is now, from the TV's last report and the time since. */
export function currentPosition(
  playback: Pick<
    PlaybackState,
    "positionMs" | "positionReportedAt" | "reportedStatus" | "durationMs"
  >,
  serverNow: number,
) {
  const since =
    playback.reportedStatus === "playing"
      ? Math.max(0, serverNow - Date.parse(playback.positionReportedAt))
      : 0;
  const position = playback.positionMs + since;
  return Math.min(position, playback.durationMs ?? position);
}
