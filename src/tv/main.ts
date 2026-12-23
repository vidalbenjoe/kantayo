import "./polyfills";
import "./styles.css";
import {
  createRoomSync,
  type RoomSync,
} from "@/features/sessions/domain/room-sync";
import { ApiProblem, get, isGone, send } from "@/shared/client/api";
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
import { focusFirst, listenToRemote } from "./remote";

const savedRoom = "kantayo.tv.session";

type Room = {
  sessionId: string;
  sync: RoomSync;
  snapshot: SessionSnapshot | null;
  code: RoomCode | null;
  /** The version of the code above. Zero means it must be fetched. */
  codeVersion: number;
};
type Screen = {
  element: HTMLElement;
  /** Shows new room state without rebuilding, so focus stays where it was. */
  update?: () => void;
  back?: () => void;
  close?: () => void;
};

let room: Room | null = null;
let screen: Screen | null = null;
const app = document.getElementById("app")!;
const notice = document.body.appendChild(h("div"));
notice.id = "notice";
notice.setAttribute("role", "status");

function show(next: Screen) {
  screen?.close?.();
  screen = next;
  app.textContent = "";
  app.appendChild(next.element);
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
    sync: createRoomSync(roomPorts(sessionId, "display"), {
      heartbeatMs: 15_000,
      onChange(state, connection) {
        if (room !== current) return;
        // The TV works without live messages, only slower. Do not worry people.
        if (connection === "offline") notice.textContent = "Reconnecting…";
        else if (offline) notice.textContent = "";
        offline = connection === "offline";
        if (!state) return;
        current.snapshot = state.snapshot;
        void loadCode(current);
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
  room = null;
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
  return {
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
        button("Control from this screen", () => show(idleScreen())),
      ),
      picture,
    ),
    update() {
      if (!first && !picture.firstChild && !timer) {
        timer = -1;
        void renew();
      }
      if (hosts().some((member) => !known.includes(member.memberId))) {
        show(idleScreen());
      }
    },
    back: () => show(idleScreen()),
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
  let shownToken = "";

  return {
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
      pin.textContent = locked
        ? ""
        : room.code.pin.replace(/^(...)(...)$/, "$1 $2");
      picture.style.visibility = locked ? "hidden" : "visible";
      if (shownToken !== room.code.roomToken) {
        shownToken = room.code.roomToken;
        picture.textContent = "";
        picture.appendChild(
          qrCode(`${location.origin}/join#t=${shownToken}`, "Room QR code"),
        );
      }
      count.textContent =
        members.length === 0
          ? "Nobody has joined yet."
          : members.length === 1
            ? "1 person is here"
            : `${members.length} people are here`;
      people.textContent = "";
      members.forEach((member) => people.appendChild(person(member)));

      const { queue } = room.snapshot;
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
  const close = () => show(idleScreen());
  const locked = room?.snapshot?.session.rules.joiningLocked ?? false;
  return {
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words menu",
        h("h1", "", "Menu"),
        button("Back to the room", close, "primary"),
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
        button("End the session", () => show(endScreen())),
      ),
    ),
    back: close,
  };
}

function endScreen(): Screen {
  return {
    element: h(
      "main",
      "screen",
      h(
        "div",
        "words",
        h("h1", "", "End the session?"),
        h("p", "", "Everyone will leave the room."),
        button("Keep singing", () => show(idleScreen()), "primary"),
        button("End the session", async () => {
          if (await act(() => send("POST", roomPath("/end")))) ended();
        }),
      ),
    ),
    back: () => show(menuScreen()),
  };
}

// --------------------------------------------------------------------- start

listenToRemote(() => screen?.back?.());

const saved = localStorage.getItem(savedRoom);
if (saved) {
  // A refresh or a power cut: go back to the same room.
  enter(saved, null);
  show(idleScreen());
} else {
  show(startScreen());
}
