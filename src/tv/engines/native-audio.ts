import type { CreateEngine } from "@/features/playback/domain/engine";
import { createSmoothClock } from "@/features/lyrics/domain/clock";
import { h } from "../dom";
import { getLyricsSettings } from "../lyrics-settings";
import { createLyricsView } from "../lyrics-view";
import { playFile } from "./media-element";

/** Some TVs can play only one thing at a time. Then moving pictures must go. */
let canPlayTwoFiles = true;
/** A pause this soon after the film starts is the film's doing. */
const conflictMs = 3000;

/** Music with Kantayo's own lyrics, over a picture, a film or our own scene. */
export const createNativeAudioEngine =
  (stage: HTMLElement): CreateEngine =>
  (media, onEvent) => {
    if (media.kind !== "native-audio") throw new Error("Not a native song");
    const { background, lyrics, lyricsOffsetMs } = media;
    const view = createLyricsView(lyrics);
    const scene = h("div", "scene");
    const readClock = createSmoothClock();
    let film: HTMLVideoElement | null = null;
    let wanted = false;
    let isPlaying = false;
    let filmStartedAt = 0;
    let frame = 0;

    // Our own scene lies underneath, so a background that fails is not missed.
    if (background?.kind === "image") {
      const picture = h("img");
      picture.alt = "";
      picture.onerror = () => picture.remove();
      picture.src = background.url;
      scene.appendChild(picture);
    } else if (background && canPlayTwoFiles) {
      film = h("video");
      film.muted = true;
      film.loop = true;
      film.tabIndex = -1;
      film.setAttribute("playsinline", "");
      film.onerror = dropFilm;
      film.src = background.url;
      scene.appendChild(film);
    }

    function dropFilm() {
      if (!film) return;
      film.onerror = null;
      film.removeAttribute("src");
      film.load();
      film.remove();
      film = null;
    }

    const music = playFile(stage, media.url, (event) => {
      if (event.type === "playing") {
        isPlaying = true;
        filmStartedAt = Date.now();
        film?.play()?.catch(() => {});
      } else {
        isPlaying = false;
        film?.pause();
      }
      // Nobody asked for this pause, so the film took the music's place.
      const isConflict = film && Date.now() - filmStartedAt < conflictMs;
      if (event.type === "paused" && wanted && isConflict) {
        canPlayTwoFiles = false;
        dropFilm();
        return music.play();
      }
      if (event.type === "error" && isConflict) canPlayTwoFiles = false;
      onEvent(event);
    });

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      const position = readClock(music.getPositionMs(), isPlaying, now);
      view.render(position + lyricsOffsetMs + getLyricsSettings().offsetMs);
    }

    return {
      ...music,
      load(startMs) {
        document.body.classList.add("native");
        stage.appendChild(scene);
        stage.appendChild(view.element);
        frame = requestAnimationFrame(draw);
        return music.load(startMs);
      },
      play() {
        wanted = true;
        music.play();
      },
      pause() {
        wanted = false;
        music.pause();
      },
      dispose() {
        cancelAnimationFrame(frame);
        document.body.classList.remove("native");
        dropFilm();
        view.dispose();
        scene.remove();
        music.dispose();
      },
    };
  };
