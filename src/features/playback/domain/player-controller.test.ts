// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { PlaybackState } from "@/shared/contracts/queue";
import type { EngineEvent, PlaybackEngine } from "./engine";
import { createPlayerController, type PlayerView } from "./player-controller";
import { currentPosition } from "./position";

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const quiet: PlaybackState = {
  playbackId: null,
  item: null,
  durationMs: null,
  stalled: false,
  problem: null,
  desiredStatus: "playing",
  seekSeq: 0,
  seekToMs: 0,
  volume: 80,
  muted: false,
  reportedStatus: "loading",
  positionMs: 0,
  positionReportedAt: new Date(0).toISOString(),
  playerEpoch: 1,
  playerOnline: true,
};

/** A room whose server and media the test controls. */
function party(songs: string[], options = { granted: true }) {
  const world = {
    offline: false,
    /** Songs whose media never loads. */
    broken: new Set<string>(),
    blocked: false,
    granted: options.granted,
    /** Songs whose media neither loads nor fails. */
    silent: new Set<string>(),
    withdrawn: new Set<string>(),
    advances: [] as string[],
    reports: [] as string[],
    engines: [] as (PlaybackEngine & {
      song: string;
      emit: (e: EngineEvent) => void;
      log: string[];
      at: number;
    })[],
    view: null as PlayerView | null,
    phases: [] as string[],
    playback: { ...quiet },
    waiting: [...songs],
    failures: 0,
  };
  const check = () => {
    if (world.offline) throw new Error("offline");
  };
  const show = (part: Partial<PlaybackState>) => {
    world.playback = { ...world.playback, ...part };
    player.update(world.playback, world.waiting.length, Date.now());
  };
  const next = () => {
    const song = world.failures < 3 ? world.waiting.shift() : undefined;
    show({
      playbackId: song ?? null,
      stalled: !song && world.failures >= 3,
      desiredStatus: "playing",
      reportedStatus: "loading",
      positionMs: 0,
      positionReportedAt: new Date().toISOString(),
    });
  };
  const player = createPlayerController(
    {
      claim: async (takeover) => {
        check();
        return {
          granted: world.granted || takeover,
          epoch: world.playback.playerEpoch,
        };
      },
      report: async ({ status, positionMs }) => {
        check();
        world.reports.push(`${status} ${positionMs}`);
        world.playback = {
          ...world.playback,
          reportedStatus: status,
          positionMs,
          positionReportedAt: new Date().toISOString(),
        };
        return { revision: 1 };
      },
      advance: async ({ reason, expectedPlaybackId }) => {
        check();
        const changed = expectedPlaybackId === world.playback.playbackId;
        world.advances.push(
          `${reason} ${expectedPlaybackId}${changed ? "" : " late"}`,
        );
        if (changed) {
          world.failures = reason === "failed" ? world.failures + 1 : 0;
          next();
        }
        return { changed, playbackId: world.playback.playbackId };
      },
      getMedia: async (song) => {
        check();
        if (world.withdrawn.has(song)) throw new Error("refused");
        return { kind: "file-video", url: song, mimeType: "video/webm" };
      },
      createEngine: (media, emit) => {
        const song = media.kind === "file-video" ? media.url : "";
        const engine = {
          song,
          emit,
          log: [] as string[],
          at: 0,
          capabilities: { volume: true },
          load: async (startMs: number) => {
            engine.log.push(`load ${startMs}`);
            engine.at = startMs;
            if (world.silent.has(song)) await new Promise(() => {});
            await new Promise((resolve) => setTimeout(resolve, 200));
            if (world.offline || world.broken.has(song))
              throw new Error("no media");
          },
          play: () => {
            engine.log.push("play");
            emit(world.blocked ? { type: "blocked" } : { type: "playing" });
          },
          pause: () => {
            engine.log.push("pause");
            emit({ type: "paused" });
          },
          seek: (ms: number) => {
            engine.log.push(`seek ${ms}`);
            engine.at = ms;
          },
          setVolume: (volume: number, muted: boolean) =>
            void engine.log.push(`volume ${volume}${muted ? " muted" : ""}`),
          getPositionMs: () => engine.at,
          dispose: () => void engine.log.push("dispose"),
        };
        world.engines.push(engine);
        return engine;
      },
      classify: (error) => {
        const { message } = error as Error;
        return message === "offline" || message === "lease-lost"
          ? message
          : "refused";
      },
    },
    (view) => {
      world.view = view;
      if (world.phases.at(-1) !== view.phase) world.phases.push(view.phase);
    },
  );
  const engine = () => world.engines.at(-1)!;
  player.update(world.playback, world.waiting.length, Date.now());
  player.start();
  return { world, player, show, engine };
}

describe("a normal evening", () => {
  test("announces and plays each song, one after another", async () => {
    const { world, engine } = party(["a", "b"]);
    await pass(1000);
    expect(world.view!.phase).toBe("announcing");
    // It is already loaded, but the singer gets time to stand up.
    expect(engine().log).not.toContain("play");
    await pass(3500);
    expect(world.view!.phase).toBe("playing");
    engine().at = 24_000;
    engine().emit({ type: "ended" });
    await pass(5000);
    expect(engine().song).toBe("b");
    expect(world.view!.phase).toBe("playing");
    engine().emit({ type: "ended" });
    await pass(1000);
    expect(world.view!.phase).toBe("idle");
    expect(world.advances).toEqual([
      "start null",
      "completed a",
      "completed b",
    ]);
    expect(world.engines.every((e) => e.log.includes("dispose"))).toBe(true);
  });

  test("starts as soon as someone reserves the first song", async () => {
    const { world, show } = party([]);
    await pass(60_000);
    expect([world.view!.phase, world.advances]).toEqual(["idle", []]);
    world.waiting.push("a");
    show({});
    await pass(5000);
    expect(world.view!.phase).toBe("playing");
  });

  test("does what the host asks", async () => {
    const { world, show, engine } = party(["a"]);
    await pass(5000);
    show({ desiredStatus: "paused" });
    expect(world.view!.phase).toBe("paused");
    show({ desiredStatus: "playing" });
    expect(world.view!.phase).toBe("playing");
    show({ volume: 30 });
    show({ muted: true });
    show({ seekSeq: 1, seekToMs: 0 });
    show({});
    expect(engine().log.slice(-3)).toEqual([
      "volume 30",
      "volume 30 muted",
      "seek 0",
    ]);
    await pass(0);
    expect(world.reports).toEqual(["playing 0", "paused 0", "playing 0"]);
  });

  test("a pause during the announcement holds the song at its start", async () => {
    const { world, show, engine } = party(["a"]);
    await pass(1000);
    show({ desiredStatus: "paused" });
    await pass(5000);
    expect(engine().log).not.toContain("play");
    expect(world.view!.phase).toBe("paused");
    show({ desiredStatus: "playing" });
    expect(world.view!.phase).toBe("playing");
  });

  test("a skip changes the song at once and silences the old one", async () => {
    const { world, show } = party(["a", "b"]);
    await pass(5000);
    const old = world.engines[0]!;
    world.waiting.shift();
    show({ playbackId: "b" });
    expect(old.log.at(-1)).toBe("dispose");
    old.emit({ type: "ended" });
    await pass(5000);
    // The old song's ending must not end the new one.
    expect(world.advances).toEqual(["start null"]);
    expect(world.engines.at(-1)!.song).toBe("b");
  });
});

describe("trouble", () => {
  test("a song that does not load is tried twice, then the next one plays", async () => {
    const { world, engine } = party(["a", "b"]);
    world.broken.add("a");
    await pass(12_000);
    expect(world.engines.map((e) => e.song)).toEqual(["a", "a", "b"]);
    expect(world.advances).toEqual(["start null", "failed a"]);
    expect(engine().log).toContain("play");
  });

  test("a song that never answers does not hold up the evening", async () => {
    const { world } = party(["a", "b"]);
    world.silent.add("a");
    await pass(50_000);
    expect(world.advances).toEqual(["start null", "failed a"]);
    expect(world.view!.phase).toBe("playing");
  });

  test("a withdrawn song is passed over at once", async () => {
    const { world } = party(["a", "b"]);
    world.withdrawn.add("a");
    await pass(6000);
    expect(world.advances).toEqual(["start null", "failed a"]);
    expect(world.engines.map((e) => e.song)).toEqual(["b"]);
  });

  test("an error in the middle continues from the same place", async () => {
    const { world, engine } = party(["a"]);
    await pass(5000);
    engine().at = 90_000;
    engine().emit({ type: "error" });
    await pass(1000);
    expect(world.engines).toHaveLength(2);
    expect(engine().log[1]).toBe("load 90000");
    expect(world.view!.phase).toBe("playing");
    expect(world.advances).toEqual(["start null"]);
  });

  test("a short hiccup is not announced, a long one is, and a stuck song is loaded again", async () => {
    const { world, engine } = party(["a"]);
    await pass(5000);
    engine().emit({ type: "buffering" });
    await pass(500);
    engine().emit({ type: "playing" });
    await pass(5000);
    expect(world.phases).not.toContain("buffering");
    engine().at = 30_000;
    engine().emit({ type: "buffering" });
    await pass(1000);
    expect(world.view!.phase).toBe("buffering");
    await pass(16_000);
    expect(engine().log[1]).toBe("load 30000");
  });

  test("losing the connection never costs anyone their song", async () => {
    const { world, engine } = party(["a", "b", "c", "d", "e"]);
    await pass(5000);
    engine().at = 10_000;
    world.offline = true;
    engine().emit({ type: "error" });
    await pass(10 * 60_000);
    expect(world.view!.phase).toBe("waiting");
    world.offline = false;
    await pass(4000);
    expect([engine().song, world.view!.phase]).toEqual(["a", "playing"]);
    expect(world.advances).toEqual(["start null"]);
  });

  test("a song that ends without a connection moves on once it is back", async () => {
    const { world, engine } = party(["a", "b"]);
    await pass(5000);
    world.offline = true;
    engine().emit({ type: "ended" });
    await pass(60_000);
    expect(world.advances).toEqual(["start null"]);
    world.offline = false;
    await pass(8000);
    expect(world.advances).toEqual(["start null", "completed a"]);
    expect(engine().song).toBe("b");
  });

  test("after three failures it waits for a person", async () => {
    const { world, show } = party(["a", "b", "c", "d"]);
    ["a", "b", "c"].forEach((song) => world.broken.add(song));
    await pass(60_000);
    expect(world.view!.phase).toBe("stalled");
    expect(world.waiting).toEqual(["d"]);
    world.waiting.shift();
    show({ playbackId: "d", stalled: false });
    await pass(5000);
    expect(world.view!.phase).toBe("playing");
  });

  test("when the browser wants a press, it asks, and then plays", async () => {
    const { world, player } = party(["a"]);
    world.blocked = true;
    await pass(5000);
    expect(world.view!.phase).toBe("blocked");
    expect(world.reports).toEqual(["blocked 0"]);
    world.blocked = false;
    player.unblock();
    expect(world.view!.phase).toBe("playing");
  });
});

describe("one screen at a time", () => {
  test("a second screen asks first, and can take over", async () => {
    const { world, player } = party(["a"], { granted: false });
    await pass(5000);
    expect([world.view!.phase, world.advances]).toEqual(["elsewhere", []]);
    player.takeOver();
    await pass(5000);
    expect(world.view!.phase).toBe("playing");
  });

  test("the first screen stops when another takes over", async () => {
    const { world, show, engine } = party(["a"]);
    await pass(5000);
    show({ playerEpoch: 2 });
    expect(world.view!.phase).toBe("elsewhere");
    expect(engine().log.at(-1)).toBe("dispose");
    await pass(60_000);
    expect(world.advances).toEqual(["start null"]);
  });

  test("a refresh joins the song where it is, without announcing it again", async () => {
    const again = party([]);
    again.world.playback = {
      ...quiet,
      playbackId: "a",
      reportedStatus: "playing",
      durationMs: 200_000,
      positionMs: 60_000,
      positionReportedAt: new Date(Date.now() - 5000).toISOString(),
    };
    again.show({});
    await pass(500);
    expect(again.engine().log).toContain("load 65000");
    expect(again.world.view!.phase).toBe("playing");
  });
});

test("position: runs while playing, stands still otherwise, and never passes the end", () => {
  const at = Date.parse("2026-01-01T00:00:10Z");
  const base = {
    positionMs: 1000,
    positionReportedAt: "2026-01-01T00:00:00Z",
    durationMs: 8000,
  };
  expect(currentPosition({ ...base, reportedStatus: "paused" }, at)).toBe(1000);
  expect(currentPosition({ ...base, reportedStatus: "playing" }, at)).toBe(
    8000,
  );
  expect(
    currentPosition(
      { ...base, durationMs: null, reportedStatus: "playing" },
      at,
    ),
  ).toBe(11_000);
  // A clock that is slightly behind must not make it run backwards.
  expect(
    currentPosition({ ...base, reportedStatus: "playing" }, at - 11_000),
  ).toBe(1000);
});
