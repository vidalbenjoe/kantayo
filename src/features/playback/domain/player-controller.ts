import type {
  PlayableDescriptor,
  PlayerClaim,
  ReportedStatus,
} from "@/shared/contracts/player";
import type { AdvanceResult, PlaybackState } from "@/shared/contracts/queue";
import type { CreateEngine, EngineEvent, PlaybackEngine } from "./engine";
import { currentPosition } from "./position";

/**
 * Runs the songs on one screen. The server decides which song plays; this plays
 * it, does what the host asks, and reports what really happens. It never
 * chooses a song or touches the queue.
 */
export type PlayerPorts = {
  claim: (takeover: boolean) => Promise<PlayerClaim>;
  report: (report: {
    playbackId: string | null;
    status: ReportedStatus;
    positionMs: number;
  }) => Promise<{ revision: number }>;
  advance: (advance: {
    reason: "start" | "completed" | "failed";
    expectedPlaybackId: string | null;
    playedMs?: number;
  }) => Promise<AdvanceResult>;
  getMedia: (playbackId: string) => Promise<PlayableDescriptor>;
  createEngine: CreateEngine;
  /** Sorts errors: no connection, another screen took over, or anything else. */
  classify: (error: unknown) => "offline" | "lease-lost" | "refused";
};

export type PlayerPhase =
  | "connecting"
  /** Another screen is playing. Someone may choose to play here instead. */
  | "elsewhere"
  /** No song. The room's waiting screen shows. */
  | "idle"
  /** Several songs failed. A host must decide to go on. */
  | "stalled"
  /** The next song is announced while it loads. */
  | "announcing"
  | "playing"
  | "paused"
  | "buffering"
  /** The browser wants a press before it plays sound. */
  | "blocked"
  /** No connection while loading. It goes on by itself. */
  | "waiting";

export type PlayerView = {
  phase: PlayerPhase;
  canSetVolume: boolean;
};

const announceMs = 4000;
const loadTimeoutMs = 20_000;
/** How long a song may wait for data before we load it again. */
const stuckMs = 15_000;
const retryMs = 3000;
/** Shorter gaps are not worth telling anyone about. */
const bufferingNoticeMs = 800;

export function createPlayerController(
  ports: PlayerPorts,
  onView: (view: PlayerView) => void,
) {
  let stopped = false;
  let phase: PlayerPhase = "connecting";
  let room: { playback: PlaybackState; waiting: number } | null = null;
  let serverOffset = 0;

  let lease: { epoch: number } | null = null;
  let claiming = false;

  /** The performance on this screen. Everything about it goes when it ends. */
  type Performance = {
    playbackId: string;
    engine: PlaybackEngine | null;
    status: ReportedStatus;
    seekSeq: number;
    /** A second failure in a row gives up on the song. */
    failures: number;
    resumeAt: number;
    finished: boolean;
    timers: Set<ReturnType<typeof setTimeout>>;
    stuck?: ReturnType<typeof setTimeout>;
  };
  let show: Performance | null = null;
  /** Playbacks being ended now. A song can fail before "start" has returned. */
  const advancing = new Set<string | null>();
  let applied = { volume: -1, muted: false };

  function setPhase(next: PlayerPhase) {
    phase = next;
    if (stopped) return;
    onView({ phase, canSetVolume: show?.engine?.capabilities.volume ?? true });
  }

  const pause = (ms: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, ms));

  // --------------------------------------------------------------------- lease

  async function claim(takeover: boolean) {
    if (claiming || stopped) return;
    claiming = true;
    try {
      const answer = await ports.claim(takeover);
      if (stopped) return;
      if (answer.granted) {
        lease = { epoch: answer.epoch };
        setPhase("idle");
        follow();
      } else {
        setPhase("elsewhere");
      }
    } catch (error) {
      if (ports.classify(error) === "offline") {
        await pause(retryMs);
        claiming = false;
        return claim(takeover);
      }
      setPhase("elsewhere");
    } finally {
      claiming = false;
    }
  }

  function loseLease() {
    lease = null;
    clear();
    setPhase("elsewhere");
  }

  // ------------------------------------------------------- following the server

  /** Makes this screen match what the server says should be happening. */
  function follow() {
    if (stopped || !lease || !room) return;
    const { playback, waiting } = room;
    if (playback.playerEpoch > lease.epoch) return loseLease();

    if (show && show.playbackId !== playback.playbackId) clear();
    if (!playback.playbackId) {
      if (playback.stalled) return setPhase("stalled");
      setPhase("idle");
      if (waiting > 0) void advance("start", null);
      return;
    }
    if (!show) return begin(playback);
    if (show.finished) return;

    if (playback.seekSeq !== show.seekSeq) {
      show.seekSeq = playback.seekSeq;
      show.resumeAt = playback.seekToMs;
      show.engine?.seek(playback.seekToMs);
      // The host's wish may be the way out of a song that hangs.
      show.failures = 0;
    }
    applyVolume(playback);
    if (phase === "announcing" || phase === "waiting") return;
    if (playback.desiredStatus === "paused") show.engine?.pause();
    else if (show.status === "paused") show.engine?.play();
  }

  function applyVolume({ volume, muted }: PlaybackState) {
    if (!show?.engine) return;
    if (applied.volume === volume && applied.muted === muted) return;
    applied = { volume, muted };
    show.engine.setVolume(volume, muted);
  }

  async function advance(
    reason: "start" | "completed" | "failed",
    expectedPlaybackId: string | null,
    playedMs?: number,
  ): Promise<void> {
    if (advancing.has(expectedPlaybackId) || stopped) return;
    advancing.add(expectedPlaybackId);
    try {
      // Naming the playback makes this safe to repeat until it gets through.
      await ports.advance({ reason, expectedPlaybackId, playedMs });
    } catch (error) {
      const kind = ports.classify(error);
      if (kind === "lease-lost") return loseLease();
      if (kind === "offline" && !stopped) {
        await pause(retryMs);
        advancing.delete(expectedPlaybackId);
        const current = room?.playback.playbackId ?? null;
        if (lease && current === expectedPlaybackId) {
          return advance(reason, expectedPlaybackId, playedMs);
        }
      }
      // "Refused" means that the room has moved on. The next update says where.
    } finally {
      advancing.delete(expectedPlaybackId);
    }
  }

  // ------------------------------------------------------------ one performance

  function begin(playback: PlaybackState) {
    // After a refresh the song is already running, so join it where it is.
    const position = currentPosition(playback, Date.now() + serverOffset);
    const joining = playback.reportedStatus !== "loading" && position > 1000;
    const mine: Performance = {
      playbackId: playback.playbackId!,
      engine: null,
      status: "loading",
      seekSeq: playback.seekSeq,
      failures: 0,
      resumeAt: joining ? position : 0,
      finished: false,
      timers: new Set(),
    };
    show = mine;
    setPhase("announcing");
    void prepare(mine, joining ? 0 : announceMs);
  }

  function clear() {
    if (!show) return;
    show.finished = true;
    show.timers.forEach(clearTimeout);
    clearTimeout(show.stuck);
    show.engine?.dispose();
    show = null;
    applied = { volume: -1, muted: false };
  }

  function later(mine: Performance, ms: number) {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        mine.timers.delete(timer);
        resolve();
      }, ms);
      mine.timers.add(timer);
    });
  }

  /** Loads the media, and plays it once the announcement has been read. */
  async function prepare(mine: Performance, announce: number) {
    const gone = () => mine.finished || show !== mine || stopped;
    const announced = later(mine, announce);
    clearTimeout(mine.stuck);
    mine.engine?.dispose();
    mine.engine = null;

    let media: PlayableDescriptor;
    try {
      media = await ports.getMedia(mine.playbackId);
    } catch (error) {
      if (gone()) return;
      const kind = ports.classify(error);
      if (kind === "lease-lost") return loseLease();
      if (kind === "refused") return giveUp(mine);
      // Without a connection nothing is wrong with the song. Wait for it.
      setPhase("waiting");
      await later(mine, retryMs);
      return prepare(mine, 0);
    }
    if (gone()) return;

    const engine = ports.createEngine(media, (event) => {
      if (!gone() && mine.engine === engine) hear(mine, event);
    });
    mine.engine = engine;
    applied = { volume: -1, muted: false };
    if (room) applyVolume(room.playback);
    try {
      await Promise.race([
        engine.load(mine.resumeAt),
        later(mine, loadTimeoutMs).then(() => {
          throw new Error("Loading took too long");
        }),
      ]);
    } catch {
      if (!gone() && mine.engine === engine) stumble(mine);
      return;
    }
    await announced;
    if (gone() || mine.engine !== engine) return;

    if (room?.playback.desiredStatus === "paused") {
      change(mine, "paused");
    } else {
      engine.play();
    }
  }

  /** What the engine says, turned into what the room should know. */
  function hear(mine: Performance, event: EngineEvent) {
    clearTimeout(mine.stuck);
    switch (event.type) {
      case "playing":
        mine.failures = 0;
        return change(mine, "playing");
      case "paused":
        return change(mine, "paused");
      case "blocked":
        return change(mine, "blocked");
      case "buffering":
        if (phase === "announcing" || phase === "waiting") return;
        mine.stuck = setTimeout(() => {
          change(mine, "buffering");
          mine.stuck = setTimeout(() => stumble(mine), stuckMs);
        }, bufferingNoticeMs);
        return;
      case "error":
        return stumble(mine);
      case "ended":
        mine.finished = true;
        void advance("completed", mine.playbackId, position(mine));
    }
  }

  function change(mine: Performance, status: ReportedStatus) {
    const isNews = mine.status !== status;
    mine.status = status;
    if (status !== "loading") setPhase(status);
    if (isNews) void report();
  }

  const position = (mine: Performance) =>
    Math.max(0, Math.round(mine.engine?.getPositionMs() ?? mine.resumeAt));

  /** Something went wrong. Try once more from the same place, then give up. */
  function stumble(mine: Performance) {
    if (mine.finished) return;
    mine.resumeAt = Math.max(mine.resumeAt, position(mine));
    if (++mine.failures > 1) return giveUp(mine);
    mine.status = "loading";
    setPhase("waiting");
    void prepare(mine, 0);
  }

  function giveUp(mine: Performance) {
    mine.finished = true;
    mine.engine?.dispose();
    void advance("failed", mine.playbackId, position(mine));
  }

  // ------------------------------------------------------------------ reporting

  /** Also proves that the TV is still here. Returns the room's revision. */
  async function report() {
    const mine = show;
    try {
      return await ports.report({
        playbackId: mine?.playbackId ?? null,
        status: mine?.status ?? "loading",
        positionMs: mine ? position(mine) : 0,
      });
    } catch (error) {
      if (ports.classify(error) === "lease-lost" && lease) loseLease();
      return null;
    }
  }

  return {
    start: () => void claim(false),
    takeOver: () => void claim(true),
    /** The room's latest state. `serverNow` corrects this screen's clock. */
    update(playback: PlaybackState, waiting: number, serverNow?: number) {
      room = { playback, waiting };
      if (serverNow !== undefined) serverOffset = serverNow - Date.now();
      follow();
    },
    /** Somebody pressed something, so the browser now allows sound. */
    unblock() {
      if (show?.status === "blocked") show.engine?.play();
    },
    report,
    hasLease: () => lease !== null,
    getPositionMs: () => (show ? position(show) : 0),
    stop() {
      stopped = true;
      clear();
    },
  };
}

export type PlayerController = ReturnType<typeof createPlayerController>;
