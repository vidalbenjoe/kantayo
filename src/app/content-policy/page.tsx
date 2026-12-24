import type { Metadata } from "next";
import { Policy } from "../policy";

export const metadata: Metadata = {
  title: "Songs and content",
  robots: { index: false },
};

export default function ContentPolicyPage() {
  return (
    <Policy title="Songs and content">
      <h2>Songs in our songbook</h2>
      <p>
        We add a song only when we own it or have permission to use it. When the
        permission ends, the song leaves the songbook. The songs you find there
        now are samples that we made ourselves, and YouTube videos.
      </p>
      <h2>Videos from YouTube</h2>
      <p>
        These belong to the people who put them on YouTube, and play in
        YouTube&apos;s own player. Kantayo does not copy, change or download
        them. A video can disappear at any time.
      </p>
      <h2>If a song is yours</h2>
      <p>
        If you own the rights to something you find in Kantayo and did not agree
        to it, we want to know. The address to write to will be here before
        Kantayo opens to the public. For a YouTube video, use{" "}
        <a href="https://support.google.com/youtube/answer/2807622">
          YouTube&apos;s own form
        </a>
        , which removes it everywhere.
      </p>
    </Policy>
  );
}
