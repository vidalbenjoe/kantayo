import type { SessionSnapshot } from "@/shared/contracts/sessions";

export type Turn = {
  when: "now" | "next";
  title: string;
  /** Tells one turn from another, so that each is announced once. */
  id: string;
};

/** Whether this person should be on their way to the microphone. */
export function turnOf({
  me,
  queue,
  playback,
}: Pick<SessionSnapshot, "me" | "queue" | "playback">): Turn | null {
  const { item } = playback;
  if (item?.memberId === me.memberId) {
    return { when: "now", title: item.song.title, id: `now ${item.id}` };
  }
  const first = queue[0];
  if (first?.memberId === me.memberId && item) {
    return { when: "next", title: first.song.title, id: `next ${first.id}` };
  }
  return null;
}
