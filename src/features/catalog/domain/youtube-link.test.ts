import { expect, test } from "vitest";
import {
  looksLikeYouTube,
  youtubePlaylistId,
  youtubeVideoId,
} from "./youtube-link";

const video = "M7lc1UVf-VE";

test.each([
  `https://www.youtube.com/watch?v=${video}`,
  `https://www.youtube.com/watch?app=desktop&v=${video}&list=PL123&index=2`,
  `https://m.youtube.com/watch?v=${video}`,
  `https://music.youtube.com/watch?v=${video}`,
  `https://youtu.be/${video}?si=AbCdEf`,
  `youtu.be/${video}`,
  `https://www.youtube.com/shorts/${video}?feature=share`,
  `https://www.youtube.com/live/${video}`,
  `https://www.youtube.com/embed/${video}`,
  `Watch this karaoke! https://youtu.be/${video}?si=x Ang ganda`,
])("finds the video in %s", (text) => {
  expect(youtubeVideoId(text)).toBe(video);
});

test.each([
  "https://www.youtube.com/@somebody",
  "https://www.youtube.com/watch?v=short",
  "https://www.youtube.com/playlist?list=PL123",
  `https://youtu.be/${video}extra`,
])("knows that %s is YouTube, but not a video", (text) => {
  expect(looksLikeYouTube(text)).toBe(true);
  expect(youtubeVideoId(text)).toBeNull();
});

test.each([
  "youtube",
  "Ulan sa Bubong",
  `https://example.com/watch?v=${video}`,
  "",
])("treats %j as an ordinary search", (text) => {
  expect(looksLikeYouTube(text)).toBe(false);
  expect(youtubeVideoId(text)).toBeNull();
});

test.each([
  ["https://www.youtube.com/playlist?list=PLabcdefghij_-1", "PLabcdefghij_-1"],
  [
    `https://www.youtube.com/watch?v=${video}&list=PLabcdefghij&index=3`,
    "PLabcdefghij",
  ],
  [`https://youtu.be/${video}?si=x`, null],
  [`https://www.youtube.com/watch?v=${video}&list=RDabcdefghijk`, null],
  ["https://example.com/playlist?list=PLabcdefghij", null],
])("the playlist in %s is %s", (text, playlist) => {
  expect(youtubePlaylistId(text)).toBe(playlist);
});
