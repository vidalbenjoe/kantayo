import "./polyfills";
import { createClient } from "@supabase/supabase-js";
import { createSmoothClock } from "./clock";
import { lineAt, lines, wordFill } from "./lyrics";

type State = { revision: number; playing: boolean; sentAt: number };

const find = (id: string) => document.getElementById(id)!;
const audio = new Audio();
// Open-source test builds of Chromium cannot play MP3. TVs can.
audio.src = audio.canPlayType("audio/mpeg") ? "/song.mp3" : "/song.webm";
audio.preload = "auto";

function playSong() {
  // Very old browsers may return nothing here.
  const result = audio.play() as Promise<void> | undefined;
  result?.catch((error: Error) => {
    report.playError = error.name;
    find("source").textContent = `Could not play: ${error.name}`;
  });
}

const report: Record<string, string | number> = {
  userAgent: navigator.userAgent,
  live: "not connected",
  liveMessages: 0,
  polledChanges: 0,
};
const delays: number[] = [];
let revision = -1;
let started = false;

// Commands arrive live, or by polling when a live message is missed.
function apply(state: State, source: "live" | "poll") {
  if (state.revision <= revision) return;
  const first = revision === -1;
  revision = state.revision;
  if (first) return;
  if (source === "live") {
    report.liveMessages = Number(report.liveMessages) + 1;
    delays.push(Date.now() + clockOffset - state.sentAt);
  } else {
    report.polledChanges = Number(report.polledChanges) + 1;
  }
  find("source").textContent =
    source === "live"
      ? "Last command came live"
      : "Last command came by polling";
  if (!started) return;
  if (state.playing) playSong();
  else audio.pause();
}

let clockOffset = 0;
function poll() {
  const asked = Date.now();
  const request = new XMLHttpRequest();
  request.open("GET", `/state?t=${asked}`);
  request.onload = () => {
    if (request.status !== 200) return;
    const body = JSON.parse(request.responseText) as State & { now: number };
    clockOffset = body.now - (asked + Date.now()) / 2;
    apply(body, "poll");
  };
  request.send();
}

function connect(config: { key: string }) {
  // This server passes the live connection on to Supabase.
  const client = createClient(location.origin, config.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  client
    .channel("tv-proof")
    .on("broadcast", { event: "state" }, (message) =>
      apply(message.payload as State, "live"),
    )
    .subscribe((status, error) => {
      report.live = error ? `${status}: ${error.message}` : status;
      find("live").textContent =
        status === "SUBSCRIBED" ? "Live: connected" : `Live: ${status}`;
    });
}

// Lyrics: two stacked copies of each word, the top one revealed as it is sung.
const lineElement = find("line");
let shownLine = -1;
let tops: HTMLElement[] = [];

function showLine(index: number) {
  shownLine = index;
  lineElement.textContent = "";
  tops = lines[index]!.words.map((word) => {
    const holder = document.createElement("span");
    holder.className = "word";
    holder.textContent = word.text;
    const top = document.createElement("span");
    top.className = "sung";
    top.textContent = word.text;
    holder.appendChild(top);
    lineElement.appendChild(holder);
    return top;
  });
  find("next").textContent = lines[index + 1]
    ? lines[index + 1]!.words.map((word) => word.text).join("")
    : "";
}

const clock = createSmoothClock();
let frames = 0;
let slowFrames = 0;
let lastFrame = 0;

function draw(now: number) {
  requestAnimationFrame(draw);
  const playing = started && !audio.paused && !audio.ended;
  if (playing) {
    frames++;
    if (now - lastFrame > 34) slowFrames++;
  }
  lastFrame = now;

  const ms = clock(audio.currentTime * 1000, now, playing);
  const index = lineAt(ms);
  if (index !== shownLine) showLine(index);
  lines[index]!.words.forEach((word, at) => {
    tops[at]!.style.clipPath =
      `inset(0 ${100 - wordFill(word, ms) * 100}% 0 0)`;
  });
  const wait = lines[index]!.startMs - ms;
  find("count").textContent =
    playing && wait > 0 && wait <= 3000
      ? "● ".repeat(Math.ceil(wait / 1000))
      : "";
}

function send() {
  const sorted = delays.slice().sort((a, b) => a - b);
  report.liveDelayMedianMs = sorted.length
    ? Math.round(sorted[Math.floor(sorted.length / 2)]!)
    : "none";
  report.lyricFrames = frames;
  report.lyricSlowFrames = slowFrames;
  const request = new XMLHttpRequest();
  request.open("POST", "/result");
  request.setRequestHeader("Content-Type", "application/json");
  request.onload = () => {
    find("saved").textContent = request.status === 204 ? "Results saved." : "";
  };
  request.send(JSON.stringify(report));
}

find("start").onclick = () => {
  started = true;
  audio.currentTime = 0;
  playSong();
  find("start").textContent = "Start again";
};
find("pause").onclick = () => {
  if (audio.paused) playSong();
  else audio.pause();
};
audio.addEventListener("ended", send);
window.addEventListener("error", (event) => {
  report.error = event.message;
  find("source").textContent = `Error: ${event.message}`;
  send();
});
window.addEventListener("unhandledrejection", (event) => {
  report.rejection = String(event.reason);
});

requestAnimationFrame(draw);
poll();
setInterval(poll, 5000);

const request = new XMLHttpRequest();
request.open("GET", "/config");
request.onload = () => connect(JSON.parse(request.responseText));
request.send();
