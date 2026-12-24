import type { CreateEngine } from "@/features/playback/domain/engine";
import {
  createPlayerController,
  type PlayerView,
} from "@/features/playback/domain/player-controller";
import type { RoomSync } from "@/features/sessions/domain/room-sync";
import { ApiProblem, get, newId, post, send } from "@/shared/client/api";
import type {
  PlayableDescriptor,
  PlayerClaim,
} from "@/shared/contracts/player";
import type { AdvanceResult } from "@/shared/contracts/queue";
import { createFileVideoEngine } from "./engines/file-video";
import { createNativeAudioEngine } from "./engines/native-audio";
import { createYouTubeEngine } from "./engines/youtube";

const reportEveryMs = 15_000;
const savedLease = "kantayo.tv.lease";

/** Kept by this tab only, so that a refresh is still the same screen. */
function getLeaseId() {
  const saved = sessionStorage.getItem(savedLease);
  if (saved) return saved;
  const made = newId();
  sessionStorage.setItem(savedLease, made);
  return made;
}

/** Picks the engine that plays a kind of media. */
export function engineFor(stage: HTMLElement): CreateEngine {
  const engines: Record<PlayableDescriptor["kind"], CreateEngine> = {
    "file-video": createFileVideoEngine(stage),
    "native-audio": createNativeAudioEngine(stage),
    youtube: createYouTubeEngine(stage),
  };
  return (media, onEvent) => engines[media.kind](media, onEvent);
}

/** Connects the playback controller to the server and to this screen. */
export function createPlayer(
  sessionId: string,
  sync: () => RoomSync,
  stage: HTMLElement,
  onView: (view: PlayerView) => void,
) {
  const leaseId = getLeaseId();
  const path = `/sessions/${sessionId}`;
  const createEngine = engineFor(stage);

  const controller = createPlayerController(
    {
      async claim(takeover) {
        const { data, revision } = await send<PlayerClaim>(
          "POST",
          `${path}/player/claim`,
          { leaseId, takeover },
        );
        await sync().catchUp(revision);
        return data;
      },
      async report(report) {
        const answer = await post(`${path}/player/report`, {
          leaseId,
          ...report,
        });
        // Also tells us if we have missed something.
        void sync().catchUp(answer.revision);
        return answer;
      },
      async advance(input) {
        const { data, revision } = await send<AdvanceResult>(
          "POST",
          `${path}/playback/advance`,
          { ...input, leaseId },
        );
        await sync().catchUp(revision);
        return data;
      },
      async getMedia(playbackId) {
        const { data } = await get<PlayableDescriptor>(
          `${path}/player/media?leaseId=${leaseId}&playbackId=${playbackId}`,
        );
        return data;
      },
      createEngine,
      classify(error) {
        const code = error instanceof ApiProblem ? error.code : "";
        if (code === "LEASE_LOST") return "lease-lost";
        // Trouble on the server passes, like a lost connection. Try again.
        return ["OFFLINE", "INTERNAL", "RATE_LIMITED"].includes(code)
          ? "offline"
          : "refused";
      },
    },
    onView,
  );

  const timer = setInterval(() => {
    if (controller.hasLease()) void controller.report();
  }, reportEveryMs);

  return {
    ...controller,
    stop() {
      clearInterval(timer);
      controller.stop();
    },
  };
}

export type Player = ReturnType<typeof createPlayer>;
