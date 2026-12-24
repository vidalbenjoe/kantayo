import "./polyfills";
import "./styles.css";
import type { PlayerView } from "@/features/playback/domain/player-controller";
import {
  createRoomSync,
  type RoomSync,
} from "@/features/sessions/domain/room-sync";
import { ApiProblem, get, isGone, send, serverNow } from "@/shared/client/api";
import { ensureSignedIn } from "@/shared/client/browser-auth";
import { roomPorts } from "@/shared/client/room-ports";
import type {
  CreatedSession,
  HostCode,
  RoomCode,
  RoomMember,
  SessionSnapshot,
} from "@/shared/contracts/sessions";
import { button, h, qrCode } from "./dom";
import { createLyricsSettingsScreen } from "./lyrics-settings-screen";
import { namedAddress } from "./named-address";
import { createPlayer, type Player } from "./player";
import { startPreview } from "./preview";
import { createPlayerScreen } from "./player-screen";
import { focusFirst, listenToRemote } from "./remote";
import {
  canFullScreen,
  isFullScreen,
  keepAwake,
  toggleFullScreen,
} from "./screen-features";

const savedRoom = "kantayo.tv.session";

type Room = {
  sessionId: string;
  sync: RoomSync;
  snapshot: SessionSnapshot | null;
  code: RoomCode | null;
  /** The version of the code above. Zero means it must be fetched. */
  codeVersion: number;
  player: Player;
  view: PlayerView;
};
type Screen = {
  /** "main" is whatever the room is doing: waiting, playing or in trouble. */
  name: "start" | "host" | "main" | "menu" | "lyrics" | "end";
  element: HTMLElement;
  /** Shows new room state without rebuilding, so focus stays where it was. */
  update?: () => void;
  back?: () => void;
  close?: () => void;
};

let room: Room | null = null;
let screen: Screen | null = null;
const app = document.getElementById("app")!;
const stage = document.getElementById("stage")!;
const notice = document.body.appendChild(h("div"));
notice.id = "notice";
notice.setAttribute("role", "status");

function show(next: Screen) {
  screen?.close?.();
  screen = next;
  app.textContent = "";
  app.appendChild(next.element);
  // YouTube's player may never be covered, so it hides behind other screens.
  document.body.classList.toggle("covered", next.name !== "main");
  document.body.classList.toggle("tuning", next.name === "lyrics");
  next.update?.();
  focusFirst();
}

function explain(error: unknown) {
  notice.textContent =
    error instanceof ApiProblem
      ? error.message
      : "Something went wrong. Please try again.";
}

const roomPath = (path = "") => `/sessions/${room!.sessionId}${path}`;
const hosts = () =>
  room?.snapshot?.members.filter((member) => member.role === "host") ?? [];

// ---------------------------------------------------------------- room state

function enter(sessionId: string, code: RoomCode | null) {
  const current: Room = {
    sessionId,
    snapshot: null,
    code,
    codeVersion: code ? 1 : 0,
    view: { phase: "connecting", canSetVolume: true },
    player: createPlayer(
      sessionId,
      () => current.sync,
      stage,
      (view) => {
        if (room !== current) return;
        const before = kindOf(current.view);
        current.view = view;
        showPhase();
        const kind = kindOf(view);
        // A song never waits for the first screen to be finished.
        const interrupts =
          screen?.name === "host" && view.phase === "announcing";
        if (interrupts || (screen?.name === "main" && kind !== before))
          goHome();
        else screen?.update?.();
      },
    ),
    sync: createRoomSync(roomPorts(sessionId, "display"), {
      // The player reports every 15 seconds, which also reveals missed messages.
      heartbeatMs: 60_000,
      onChange(state, connection) {
        if (room !== current) return;
        // The TV works without live messages, only slower. Do not worry people.
        if (connection === "offline") notice.textContent = "Reconnecting…";
        else if (offline) notice.textContent = "";
        offline = connection === "offline";
        if (!state) return;
        current.snapshot = state.snapshot;
        void loadCode(current);
        const { playback, queue } = state.snapshot;
        current.player.update(playback, queue.length, serverNow());
        screen?.update?.();
      },
      onGone() {
        if (room === current) ended();
      },
    }),
  };
  room = current;
  localStorage.setItem(savedRoom, sessionId);
  current.sync.start();
  current.player.start();
}

const songPhases = [
  "announcing",
  "waiting",
  "playing",
  "paused",
  "buffering",
  "blocked",
];
const kindOf = ({ phase }: PlayerView) =>
  songPhases.includes(phase)
    ? "song"
    : phase === "stalled" || phase === "elsewhere"
      ? phase
      : "idle";

/** The page's looks depend on what plays, for example whether video shows. */
function showPhase() {
  const phase = room?.view.phase ?? "idle";
  const hasPicture = songPhases.slice(2).includes(phase);
  document.body.classList.toggle("has-picture", hasPicture);
  keepAwake(phase === "playing");
}

let offline = false;
let loadingCode = false;

/**
 * The PIN is never sent live, so fetch it when the room says it changed. Keeps
 * going until it is right: an old PIN on screen would turn people away.
 */
async function loadCode(current: Room) {
  if (loadingCode) return;
  loadingCode = true;
  while (
    room === current &&
    current.snapshot &&
    current.codeVersion !== current.snapshot.session.codeVersion
  ) {
    const wanted = current.snapshot.session.codeVersion;
    try {
      const { data } = await get<RoomCode>(
        `/sessions/${current.sessionId}/pairing`,
      );
      current.code = data;
      current.codeVersion = wanted;
      if (room === current) screen?.update?.();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
  loadingCode = false;
}

window.addEventListener("online", () => room?.sync.setOnline(true));
window.addEventListener("offline", () => room?.sync.setOnline(false));

function ended() {
  room?.sync.stop();
  room?.player.stop();
  room = null;
  showPhase();
  offline = false;
  localStorage.removeItem(savedRoom);
  notice.textContent = "";
  show(startScreen("Salamat! The session has ended."));
}

/** Runs a command, shows any problem, and waits until its result is here. */
async function act(action: () => Promise<{ revision: number }>) {
  try {
    notice.textContent = "";
    const { revision } = await action();
    await room?.sync.catchUp(revision);
    return true;
  } catch (error) {
    if (error instanceof ApiProblem && isGone(error.code)) ended();
    else explain(error);
    return false;
  }
}

// ------------------------------------------------------------------- screens

function goHome() {
  if (!room) return show(startScreen());
  const kind = kindOf(room.view);
  show(
    kind === "song"
      ? songScreen()
      : kind === "stalled"
        ? stalledScreen()
        : kind === "elsewhere"
          ? elsewhereScreen()
          : idleScreen(),
  );
}

const control = (action: string, value: object = {}) =>
  act(() =>
    send("POST", roomPath("/playback/control"), {
      action,
      ...(["play", "pause", "restart"].includes(action)
        ? { playbackId: room!.snapshot!.playback.playbackId }
        : {}),
      ...value,
    }),
  );
const advance = (reason: "skipped" | "resume") =>
  act(() =>
    send("POST", roomPath("/playback/advance"), {
      reason,
      expectedPlaybackId: room!.snapshot!.playback.playbackId,
    }),
  );

const playerScreen = createPlayerScreen({
  control,
  skip: () => advance("skipped"),
  unblock: () => room?.player.unblock(),
  async openMenu() {
    // Covering YouTube's player is not allowed, so pause it and put it away.
    if (document.body.classList.contains("youtube")) await control("pause");
    show(menuScreen());
  },
});
setInterval(() => {
  if (screen?.element === playerScreen.element) {
    playerScreen.tick(room?.player.getPositionMs() ?? 0);
  }
}, 500);

let smallCode: { token: string; picture: SVGElement } | null = null;

function songScreen(): Screen {
  return {
    name: "main",
    element: playerScreen.element,
    update() {
      if (!room?.snapshot) return;
      const { playback, queue, session } = room.snapshot;
      const open = !session.rules.joiningLocked && room.code;
      if (open && smallCode?.token !== open.roomToken) {
        smallCode = {
          token: open.roomToken,
          picture: qrCode(joinLink(open.roomToken), "Room QR code"),
        };
      }
      playerScreen.update({
        view: room.view,
        playback,
        queue,
        pin: open ? spaced(open.pin) : "",
        joinAddress: `${location.host}/join`,
        code: open ? smallCode!.picture : null,
        positionMs: room.player.getPositionMs(),
      });
    },
    back: () => void playerScreen.closeControls(),
  };
}

const joinLink = (token: string) => `${location.origin}/join#t=${token}`;
const spaced = (pin: string) => pin.replace(/^(...)(...)$/, "$1 $2");

function stalledScreen(): Screen {
  const problem = h("p");
  return {
    name: "main",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "Teka muna…"),
        problem,
        h(
          "p",
          "quiet",
          "Several songs in a row could not be played. Check this screen's internet connection. The songs that are waiting are safe.",
        ),
        button("Try again", () => advance("resume"), "primary"),
        button("Menu", () => show(menuScreen())),
      ),
    ),
    update() {
      const failed = room?.snapshot?.playback.problem;
      problem.textContent = failed ? `The last one was “${failed.title}”.` : "";
    },
  };
}

function elsewhereScreen(): Screen {
  return {
    name: "main",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "Playing on another screen"),
        h("p", "quiet", "Only one screen can play at a time."),
        button("Play here instead", () => room?.player.takeOver(), "primary"),
      ),
    ),
  };
}

function startScreen(message = "Kanta tayo, kahit saan."): Screen {
  const lit = [1, 4, 6, 11];
  const panes = h("div", "panes");
  for (let pane = 0; pane < 16; pane++) {
    panes.appendChild(h("i", lit.includes(pane) ? "lit" : ""));
  }
  const start = button(
    "Start karaoke",
    async () => {
      notice.textContent = "";
      try {
        await ensureSignedIn();
        const { data } = await send<CreatedSession>("POST", "/sessions", {
          name: "Kantahan",
        });
        enter(data.sessionId, data);
        show(hostScreen(data));
      } catch (error) {
        explain(error);
      }
    },
    "primary big",
  );
  const better = namedAddress(location);
  return {
    name: "start",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "Kantayo"),
        h("p", "accent", message),
        h("p", "quiet", "Your phone is the songbook. No app needed."),
        start,
        ...(better
          ? [
              h(
                "p",
                "quiet",
                "YouTube blocks many songs at this address. The other address is for testing at home, and plays them.",
              ),
              button("Use the other address", () => location.assign(better)),
            ]
          : []),
      ),
      panes,
    ),
  };
}

function hostScreen(first: HostCode | null): Screen {
  const known = hosts().map((member) => member.memberId);
  const picture = h("div", "code");
  let timer = 0;

  function display(code: HostCode) {
    picture.textContent = "";
    picture.appendChild(
      qrCode(`${location.origin}/join#h=${code.hostToken}`, "Host QR code"),
    );
    // Replace it a minute early, so a code on screen always works.
    const left = Date.parse(code.hostExpiresAt) - Date.now();
    timer = window.setTimeout(renew, Math.max(30_000, left - 60_000));
  }
  async function renew() {
    await act(async () => {
      const answer = await send<HostCode>(
        "POST",
        roomPath("/pairing/host-code"),
      );
      if (picture.isConnected) display(answer.data);
      return answer;
    });
  }
  if (first) display(first);

  return {
    name: "host",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "Who is hosting?"),
        h("p", "", "Scan this with the host's phone."),
        h(
          "p",
          "quiet",
          "It works once. The host can change the queue, manage guests and end the session.",
        ),
        button("Control from this screen", () => goHome()),
      ),
      picture,
    ),
    update() {
      if (!first && !picture.firstChild && !timer) {
        timer = -1;
        void renew();
      }
      if (hosts().some((member) => !known.includes(member.memberId))) {
        goHome();
      }
    },
    back: () => goHome(),
    close: () => clearTimeout(timer),
  };
}

function person(member: RoomMember) {
  const host = member.role === "host";
  return h(
    "li",
    `${host ? "host" : ""} ${member.online ? "" : "away"}`,
    host ? `${member.displayName} · Host` : member.displayName,
  );
}

function idleScreen(): Screen {
  const picture = h("div", "code");
  const people = h("ul", "people");
  const count = h("p", "quiet");
  const instructions = h("p", "accent");
  const pin = h("p", "pin");
  const next = h("ol", "next");
  const problem = h("p", "quiet");
  let shownToken = "";

  return {
    name: "main",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "Sali na!"),
        instructions,
        pin,
        count,
        people,
        problem,
        button("Menu", () => show(menuScreen())),
      ),
      h("div", "side", picture, next),
    ),
    update() {
      if (!room?.snapshot || !room.code) return;
      const { members, session } = room.snapshot;
      const locked = session.rules.joiningLocked;
      const local = /^(localhost|127\.)/.test(location.hostname);
      instructions.textContent = locked
        ? "The room is locked. Nobody new can join."
        : local
          ? "Phones cannot open “localhost”. Use this computer's Wi-Fi address."
          : `Scan the code, or go to ${location.host}/join and enter:`;
      pin.textContent = locked ? "" : spaced(room.code.pin);
      picture.style.visibility = locked ? "hidden" : "visible";
      if (shownToken !== room.code.roomToken) {
        shownToken = room.code.roomToken;
        picture.textContent = "";
        picture.appendChild(qrCode(joinLink(shownToken), "Room QR code"));
      }
      count.textContent =
        members.length === 0
          ? "Nobody has joined yet."
          : members.length === 1
            ? "1 person is here"
            : `${members.length} people are here`;
      people.textContent = "";
      members.forEach((member) => people.appendChild(person(member)));

      const { queue, playback } = room.snapshot;
      problem.textContent = playback.problem
        ? `“${playback.problem.title}” could not be played.`
        : "";
      next.textContent = "";
      for (const { song, singerName } of queue.slice(0, 3)) {
        next.appendChild(
          h("li", "", song.title, h("span", "quiet", ` · ${singerName}`)),
        );
      }
      if (queue.length > 3) {
        next.appendChild(h("li", "quiet", `and ${queue.length - 3} more`));
      }
    },
    back: () => show(menuScreen()),
  };
}

function menuScreen(): Screen {
  const close = () => goHome();
  const locked = room?.snapshot?.session.rules.joiningLocked ?? false;
  return {
    name: "menu",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words menu",
        h("h1", "", "Menu"),
        button(
          kindOf(room!.view) === "song"
            ? "Back to the song"
            : "Back to the room",
          close,
          "primary",
        ),
        button("Connect a host's phone", () => show(hostScreen(null))),
        button("Change the room code", async () => {
          if (await act(() => send("POST", roomPath("/pairing/rotate")))) {
            close();
          }
        }),
        button(locked ? "Unlock the room" : "Lock the room", async () => {
          const change = { joiningLocked: !locked };
          if (await act(() => send("PATCH", roomPath(), change))) close();
        }),
        ...(canFullScreen
          ? [
              button(
                isFullScreen() ? "Leave full screen" : "Full screen",
                () => {
                  toggleFullScreen();
                  close();
                },
              ),
            ]
          : []),
        button("Lyrics settings", () => show(lyricsScreen())),
        button("End the session", () => show(endScreen())),
      ),
    ),
    back: close,
  };
}

function lyricsScreen(): Screen {
  return {
    name: "lyrics",
    ...createLyricsSettingsScreen(() => goHome()),
    back: () => goHome(),
  };
}

function endScreen(): Screen {
  return {
    name: "end",
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "End the session?"),
        h("p", "", "Everyone will leave the room."),
        button("Keep singing", () => goHome(), "primary"),
        button("End the session", async () => {
          if (await act(() => send("POST", roomPath("/end")))) ended();
        }),
      ),
    ),
    back: () => show(menuScreen()),
  };
}

// --------------------------------------------------------------------- start

const onSongScreen = () =>
  screen?.element === playerScreen.element && kindOf(room!.view) === "song";

listenToRemote({
  onBack: () => screen?.back?.(),
  onMediaKey(key) {
    if (!onSongScreen()) return;
    const paused = room!.snapshot!.playback.desiredStatus === "paused";
    if (key === "next") void advance("skipped");
    else if (key === "play" || (key === "toggle" && paused))
      void control("play");
    else void control("pause");
  },
  /** While a song plays, the first press only brings the controls. */
  onPress() {
    if (!onSongScreen() || room!.view.phase === "blocked") return false;
    const wereOpen = playerScreen.areControlsOpen();
    playerScreen.openControls();
    return !wereOpen;
  },
});

const saved = localStorage.getItem(savedRoom);
if (location.hash === "#preview" && parent !== window) {
  startPreview(stage, app);
} else if (saved) {
  // A refresh or a power cut: go back to the same room.
  enter(saved, null);
  goHome();
} else {
  show(startScreen());
}
