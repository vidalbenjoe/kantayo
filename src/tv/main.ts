import "./polyfills";
import "./styles.css";
import { ApiProblem, get, isGone, send } from "@/shared/client/api";
import { ensureSignedIn } from "@/shared/client/browser-auth";
import type {
  CreatedSession,
  HostCode,
  RoomCode,
  RoomMember,
  SessionSnapshot,
} from "@/shared/contracts/sessions";
import { button, h, qrCode } from "./dom";
import { focusFirst, listenToRemote } from "./remote";

const pollEveryMs = 3000;
const savedRoom = "kantayo.tv.session";

type Room = {
  sessionId: string;
  snapshot: SessionSnapshot | null;
  revision: number;
  code: RoomCode | null;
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

let failures = 0;

async function refresh() {
  const current = room;
  if (!current) return;
  try {
    const answer = await get<SessionSnapshot>(
      `/sessions/${current.sessionId}/snapshot?as=display`,
    );
    // The codes may have changed too, for example from the host's phone.
    const code =
      current.code && current.revision === answer.revision
        ? current.code
        : (await get<RoomCode>(`/sessions/${current.sessionId}/pairing`)).data;
    if (room !== current) return;
    Object.assign(current, {
      snapshot: answer.data,
      revision: answer.revision,
      code,
    });
    if (failures > 0) notice.textContent = "";
    failures = 0;
    screen?.update?.();
  } catch (error) {
    if (room !== current) return;
    if (error instanceof ApiProblem && isGone(error.code)) return ended();
    // A single missed check is not worth a message.
    if (++failures === 2) notice.textContent = "Reconnecting…";
  }
}

function enter(sessionId: string, code: RoomCode | null) {
  room = { sessionId, snapshot: null, revision: 0, code };
  localStorage.setItem(savedRoom, sessionId);
}

function ended() {
  room = null;
  localStorage.removeItem(savedRoom);
  notice.textContent = "";
  show(startScreen("Salamat! The session has ended."));
}

async function act(action: () => Promise<unknown>) {
  try {
    notice.textContent = "";
    await action();
    await refresh();
  } catch (error) {
    if (error instanceof ApiProblem && isGone(error.code)) ended();
    else explain(error);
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
        await refresh();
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
      const { data } = await send<HostCode>(
        "POST",
        roomPath("/pairing/host-code"),
      );
      if (picture.isConnected) display(data);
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
      picture,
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
        button("Change the room code", () =>
          act(async () => {
            await send("POST", roomPath("/pairing/rotate"));
            close();
          }),
        ),
        button(locked ? "Unlock the room" : "Lock the room", () =>
          act(async () => {
            await send("PATCH", roomPath(), { joiningLocked: !locked });
            close();
          }),
        ),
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
        button("End the session", () =>
          act(async () => {
            await send("POST", roomPath("/end"));
            ended();
          }),
        ),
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
  void refresh();
} else {
  show(startScreen());
}

(function poll() {
  setTimeout(() => void refresh().finally(poll), pollEveryMs);
})();
