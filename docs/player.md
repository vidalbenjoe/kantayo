# TV Player

Status: Built 2026-12-23 for videos with lyrics in the picture, and 2026-12-24 for music with [our own lyrics](lyrics-engine-design.md).

## 1. Who decides what

| | Decided by | Where |
| --- | --- | --- |
| Which song plays, and what is next | Server | [Queue engine](queue-engine.md) |
| Play, pause, restart, volume | Host, stored on the server | `session_playback` |
| What really happens, and the position | The TV, reported to the server | `player/report` |
| How to play a kind of media | An engine | `src/tv/engines` |

The TV never chooses a song or reorders anything. It sees that songs wait and asks the server to `start`.

```mermaid
flowchart LR
    Q[Queue engine] -->|room state| C[Player controller]
    H[Host's phone] -->|control| Q
    C -->|start, completed, failed| Q
    C -->|report| Q
    C --> E{Engine}
    E --> F[Video file]
    E --> N[Music with our own lyrics]
    E --> Y[YouTube, free beta only]
    P[Provider on the server] -->|signed address or video id| C
```

`src/features/playback/domain/player-controller.ts` runs the songs. It knows only the `PlaybackEngine` interface, so a new kind of media needs an engine and a provider, and no change to the queue, the phones or the controller.

## 2. What the screen shows

```mermaid
stateDiagram-v2
    [*] --> connecting
    connecting --> idle
    connecting --> elsewhere: another screen plays
    elsewhere --> idle: Play here instead
    idle --> announcing: a song waits
    announcing --> playing: loaded, after 4 seconds
    announcing --> waiting: no connection
    waiting --> playing
    playing --> paused
    paused --> playing
    playing --> buffering
    buffering --> playing
    playing --> blocked: browser wants a press
    blocked --> playing: any press on the button
    playing --> announcing: song ends, next one waits
    playing --> idle: song ends, queue empty
    announcing --> stalled: three failures in a row
    stalled --> announcing: host tries again
```

- **Before a song:** singer, title, artist, the next three songs and the room code. The song loads meanwhile.
- **During a song:** nothing but the picture and a small address with the PIN. Title and singer show for 8 seconds, the next song in the last 15.
- **Controls:** the first press on the remote only shows them, so nobody pauses a singer by accident. They hide after 6 seconds. Media keys work directly.
- **No song:** the waiting screen with the large QR code.

## 3. When things go wrong

| Problem | What happens |
| --- | --- |
| A video does not load, or breaks | Loaded once more from the same place, then given up. The next song plays |
| It waits for data for 15 seconds | Loaded again |
| No connection | What is loaded plays on. The TV retries every 3 seconds and never gives up on a song because of it |
| The song ends without a connection | The queue moves on once the connection is back |
| Three songs in a row fail | The queue waits for a host, so reservations are not used up |
| The page is refreshed | The song goes on where it was |
| A second tab or screen opens | It asks before taking over. The first one then stops |
| The browser blocks sound | One large button, already focused. The host's phone says so too |
| The TV falls silent | Phones say so after 40 seconds, or 5 seconds after a control had no effect |

## 4. Media

| Source | State |
| --- | --- |
| Video files (MP4, WebM) in private storage | In use |
| YouTube | On during the free beta |
| Music (MP3, WebM) with our own lyrics, over a picture, a film or our own scene | In use |

The server signs an address for the current song only, for the screen that plays, valid for the song's length plus 30 minutes. In local development the app passes media on, because a TV cannot reach the local database. Elsewhere it comes straight from storage.

### YouTube

The owner switched it on for the free beta on 2026-12-24 ([ADR-0016](decisions/0016-youtube-in-free-beta.md)). It is controlled by `system_settings.youtube_enabled`, and anything but `true` means off.

**It must be off, or free for everyone, before Kantayo sells access.** YouTube [forbids charging users](https://developers.google.com/youtube/terms/developer-policies) to watch embedded videos. There are no paid sessions yet, so nothing enforces this in code. Phase 14 must add that rule before anything is sold.

Its other rules are built in: nothing is drawn over the player, not even an invisible layer; it is visible before it starts; its own controls stay; it pauses when the page is hidden or a menu opens. The phone links to YouTube's terms and Google's privacy policy wherever it offers videos. Kantayo's own privacy notice must mention YouTube before the public beta.

Its length is unknown until it plays, so phones show no progress bar and the TV cannot announce the end.

## 5. Limitations

### Browsers

| Limitation | Effect |
| --- | --- |
| Browsers may block sound until somebody presses something | One press after opening the TV page. Chrome usually allows it again after a refresh |
| Volume changes Kantayo's sound, not the TV's | Set the TV's own volume first |
| Full screen needs a press and some TV browsers do not offer it | The button is hidden where it does not exist |
| Keeping a laptop awake needs `https` and a recent browser | On older ones, turn off sleep yourself |
| A duplicated tab copies the first tab's identity | Both may play. Open a new tab instead |
| Pointer remotes send no arrow keys | Everything also works by pointing and clicking |
| Browser tests imitate a browser that blocks sound | Chrome decides from its own history with a site, which a test cannot rely on |

### Media

| Limitation | Effect |
| --- | --- |
| Which formats play depends on the screen | MP4 with H.264 and AAC is the safest. WebM with VP9 also played on the owner's 2019 TV |
| No conversion or quality levels | A slow connection waits rather than showing a lower quality |
| The next song is not loaded in advance | The announcement hides 4 seconds of loading |
| Lyrics in the picture of a video | Their size, colour and timing cannot be changed. Those of native songs can |
| Some TVs play only one file at a time | A film behind the lyrics then disappears and our own scene shows. Pictures always work |
| YouTube shows advertisements, and owners can remove or block videos | Blocked videos are passed over |
| YouTube on old TVs is uncertain | On Chromium 64 real video played, with one harmless error in YouTube's own code. YouTube may stop supporting old browsers |
| YouTube refuses many videos when the page's address is a bare number | Use a name. Measured on 2026-12-24: 6 of 8 karaoke videos failed at `192.168.x.x`, and all 8 played at names and `localhost` |

## 6. Tested

- The controller with a fake player and server: 18 cases, including outages of ten minutes and requests that overlap.
- Browsers: ten songs in a row, control from a phone within a second, refresh, takeover, broken files, a connection lost in the middle of a song, and screens from 1280×720 to 3840×2160, 1440×900 desktop and full screen.
- Chromium 64, close to the owner's 2019 TV: playing, pausing, the next song and refreshing.
- Native songs: see [the lyrics design](lyrics-engine-design.md#8-test-cases).
- The real YouTube player in current Chrome: pasting a link, reserving, playing, pausing from the phone and the next song.

**Not tested:** a real TV with this player.
