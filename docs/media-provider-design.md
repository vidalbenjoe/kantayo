# Media Provider Design

Status: Approved 2026-12-23. The licensing section is product research, not legal advice. Obtain Philippine counsel before any public launch.

## 1. Playback modes

| | Mode A: embedded-lyrics video | Mode B: native |
| --- | --- | --- |
| Media | MP4, WebM | MP3 (audio), plus background |
| Lyrics | Already in the picture | Drawn by Kantayo |
| Overlay | Never lyrics | Lyrics, countdown, interlude |
| Data per 4-minute song | About 75 MB at 2.5 Mbps | About 6 MB at 192 kbps |

Native mode is the preferred format: around 12 times less data, sharper text, adjustable timing, and it is what makes Kantayo distinctive.

## 2. Two separate parts

**Source provider** (server): turns a media source into something playable.
**Playback engine** (TV browser): plays it.

```mermaid
flowchart LR
    MS[Media source] --> PR{Provider}
    PR --> SP[Storage provider]
    SP --> D[PlayableDescriptor]
    D --> EN{Engine}
    EN --> NA[Native audio engine]
    EN --> FV[File video engine]
```

```ts
type PlayableDescriptor =
  | { kind: "native-audio"; url: string; mimeType: string;
      lyrics: LyricsDocument; lyricsOffsetMs: number;
      background: { kind: "image" | "video"; url: string } | null }
  | { kind: "file-video"; videoUrl: string; expiresAt: string };

interface MediaSourceProvider {
  readonly id: string;          // "storage" in the MVP
  validate(source: MediaSourceRecord): Promise<ValidationResult>;
  resolve(source: MediaSourceRecord): Promise<PlayableDescriptor>;
}

interface PlaybackEngine {
  readonly capabilities: { volume: boolean; seek: boolean; preload: boolean };
  load(descriptor: PlayableDescriptor, signal: AbortSignal): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  seek(positionMs: number): void;
  setVolume(volume: number, muted: boolean): void;
  getPositionMs(): number;
  subscribe(listener: (event: EngineEvent) => void): () => void;
  dispose(): void;
}
```

`EngineEvent` covers `ready`, `playing`, `paused`, `buffering`, `ended`, `autoplay-blocked` and `error`.

CDG or MIDI later means a new descriptor kind and a new engine. Nothing in the queue or remote changes.

## 3. Storage delivery

- One private bucket, `media`, for music, videos and backgrounds. Lyrics files are small text and stay in the database.
- The server signs a URL only for the current playback, for the display holding the lease. It lasts song length plus 30 minutes.
- The TV downloads directly from storage. Vercel never proxies media.
- Not built: preloading the next native song. The announcement hides 4 seconds of loading, so it helps only on slow connections. It would need a descriptor for the next queued item, so `player/media` would also return `next` when the current song has under 30 seconds left.
- Signed URLs can be copied while valid. This deters casual reuse; it is not DRM. A licensor may demand more.

### Upload validation

1. Browser requests an upload slot with file name, size and type.
2. Server checks permission, size limit and allowed type, then returns a signed upload URL.
3. On completion the server reads the file's first bytes to confirm its real type, and records its size. A hash was planned, but would mean sending the whole file through our server.
4. The admin's browser reads the duration; the admin previews before publishing.

Accepted: MP3; MP4 with H.264 and AAC; WebM with VP9 or VP8 and Opus or Vorbis; JPEG, PNG, WebP. H.264 MP4 is preferred because it has the widest TV hardware support. No server transcoding in the MVP.

## 4. YouTube

On during the free beta. See [player.md](player.md#youtube) for the rules it follows and [ADR-0016](decisions/0016-youtube-in-free-beta.md) for what must happen before Kantayo sells access.

## 5. Content licensing

### Rights involved

| Right | Covers | Usually held by |
| --- | --- | --- |
| Public performance and communication to the public | Streaming or playing the composition | Composer or publisher, often through a collecting society |
| Reproduction (mechanical) | Copying the composition into a new recording | Publisher |
| Synchronisation | Timing music to visuals or displayed lyrics | Publisher |
| Lyrics display | Showing the words | Publisher |
| Sound recording (master) | The instrumental itself | Karaoke producer |

One licence rarely covers all five.

### Philippine context

- FILSCAP licenses musical public performance and was [reported in 2026](https://www.philstar.com/cebu-business/2026/06/30/2538773/filscap-pushes-music-licensing-compliance) as the only government-accredited organisation doing so.
- In [G.R. No. 188933](https://sc.judiciary.gov.ph/wp-content/uploads/2023/08/188933.pdf) (Philippine Home Cable v. FILSCAP, 2023), the Supreme Court held that showing karaoke channels on cable without a licence infringed the right to **communicate a work to the public**. The operator had bought its videoke discs from a supplier and was still liable. A streaming service should assume it needs its own licence, even when customers sing at home.
- Research did not find an official source confirming who grants mechanical, synchronisation and lyrics rights for karaoke. Assume direct publisher deals until counsel or FILSCAP confirms.

### Sources compared

| Source | Reality | Verdict |
| --- | --- | --- |
| Commissioned recordings of public-domain songs | Kantayo owns the recording. Confirm both the song and arrangement are free of copyright | **Start here** |
| Original songs from independent Filipino artists | Written permission covering all five rights | **Start here** |
| Licensed karaoke API such as [Stingray](https://karaoke-api-doc.stingray.com/docs/introduction/getting-started), or Singa's partners | Large catalogues; needs a commercial agreement. Price and OPM coverage unknown. Stingray's terms forbid offline storage | **Enquire during the build** |
| OPM karaoke producers and labels | Best audience fit, slow negotiation | **Pursue for launch** |
| YouTube embeds | Cannot be part of a paid session | **Free beta only** |
| Purchased tracks such as [Karaoke Version](https://www.karaoke-version.com/licensing-terms.html) | Its licence excludes mobile applications | **Do not use** |
| User uploads | Users rarely hold the rights; needs takedown handling | Not in MVP |
| Scraped lyrics, ripped video | Prohibited | **Never** |

### Main business risk

The software can be finished long before a popular OPM catalogue is licensed. Begin licensing enquiries in Phase 1, and treat the private beta as a test of the experience with a small, clean catalogue of roughly 20 to 30 songs.

### Built-in safeguards

- A source cannot be published without a current rights record.
- Expired rights remove a song from search and stop new reservations.
- Playback history supports usage reporting to licensors.
- The public site has a takedown contact.
