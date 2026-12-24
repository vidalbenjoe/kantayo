import type { CreateEngine } from "@/features/playback/domain/engine";

/*
  Plays YouTube videos in YouTube's own player. Reached only while the server's
  "youtube_enabled" setting is on, as it is during the free beta (ADR-0016).

  YouTube's rules shape this file and the screen around it: nothing may cover the
  player, it must be visible before it starts, its controls stay, and it may not
  play in the background. https://developers.google.com/youtube/terms
*/

type YouTubePlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  destroy: () => void;
};
type YouTubeApi = {
  Player: new (element: HTMLElement, options: object) => YouTubePlayer;
};
type YouTubeWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

const page = window as YouTubeWindow;
let api: Promise<YouTubeApi> | undefined;

function loadApi() {
  api ??= new Promise<YouTubeApi>((resolve, reject) => {
    page.onYouTubeIframeAPIReady = () => resolve(page.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = undefined;
      script.remove();
      reject(new Error("YouTube could not be reached"));
    };
    document.head.appendChild(script);
  });
  return api;
}

const states = { ended: 0, playing: 1, paused: 2, buffering: 3 };

export const createYouTubeEngine =
  (stage: HTMLElement): CreateEngine =>
  (media, onEvent) => {
    if (media.kind !== "youtube") throw new Error("Not a YouTube video");
    const { videoId } = media;
    let player: YouTubePlayer | undefined;
    let disposed = false;

    const onVisibility = () => {
      if (document.hidden) player?.pauseVideo();
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.body.classList.add("youtube");

    return {
      capabilities: { volume: true },
      async load(startMs) {
        const { Player } = await loadApi();
        if (disposed) return;
        const holder = stage.appendChild(document.createElement("div"));
        await new Promise<void>((resolve, reject) => {
          let ready = false;
          player = new Player(holder, {
            width: "100%",
            height: "100%",
            videoId,
            playerVars: {
              start: Math.floor(startMs / 1000),
              controls: 1,
              rel: 0,
              playsinline: 1,
              origin: location.origin,
            },
            events: {
              onReady: () => {
                ready = true;
                resolve();
              },
              // Removed, private, or not allowed to be embedded
              onError: () => {
                if (ready) onEvent({ type: "error" });
                else reject(new Error("YouTube refused the video"));
              },
              onAutoplayBlocked: () => onEvent({ type: "blocked" }),
              onStateChange: ({ data }: { data: number }) => {
                if (disposed) return;
                if (data === states.playing) onEvent({ type: "playing" });
                if (data === states.paused) onEvent({ type: "paused" });
                if (data === states.buffering) onEvent({ type: "buffering" });
                if (data === states.ended) onEvent({ type: "ended" });
              },
            },
          });
        });
      },
      play() {
        // The player must be on screen before it starts.
        document.body.classList.add("revealed");
        player?.playVideo();
      },
      pause: () => player?.pauseVideo(),
      seek: (positionMs) => player?.seekTo(positionMs / 1000, true),
      setVolume(volume, muted) {
        player?.setVolume(volume);
        if (muted) player?.mute();
        else player?.unMute();
      },
      getPositionMs: () => (player?.getCurrentTime?.() ?? 0) * 1000,
      dispose() {
        disposed = true;
        document.removeEventListener("visibilitychange", onVisibility);
        document.body.classList.remove("youtube", "revealed");
        player?.destroy();
        stage.textContent = "";
      },
    };
  };
