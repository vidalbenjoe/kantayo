import type { SessionSnapshot } from "@/shared/contracts/sessions";
import { ApiProblem, get, isGone, post } from "./api";
import { openLiveChannel } from "./live";

/** Connects the sync logic in features/sessions/domain to the real server. */
export function roomPorts(sessionId: string, as: "display" | "person") {
  const query = as === "display" ? "?as=display" : "";
  return {
    getSnapshot: () =>
      get<SessionSnapshot>(`/sessions/${sessionId}/snapshot${query}`),
    heartbeat: () => post(`/sessions/${sessionId}/heartbeat${query}`),
    openChannel: openLiveChannel,
    isGone: (error: unknown) =>
      error instanceof ApiProblem && isGone(error.code),
  };
}
