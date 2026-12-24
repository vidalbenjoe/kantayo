import type { Metadata } from "next";
import Link from "next/link";
import { Policy } from "../policy";

export const metadata: Metadata = { title: "Terms", robots: { index: false } };

export default function TermsPage() {
  return (
    <Policy title="Terms">
      <h2>What Kantayo is</h2>
      <p>
        Kantayo lets a group sing karaoke together on one screen. During the
        test it is free, may change, and may stop working at times.
      </p>
      <h2>Using it</h2>
      <ul>
        <li>
          Kantayo is for private gatherings. Singing in public, or in a
          business, may need permission from the owners of the songs.
        </li>
        <li>
          Choose a name that others in the room are happy to see on the TV.
        </li>
        <li>The host may remove people and songs, and may end the session.</li>
        <li>
          Do not try to enter rooms you were not invited to, or to disturb the
          service.
        </li>
      </ul>
      <h2>YouTube</h2>
      <p>
        YouTube videos play in YouTube&apos;s own player. By using them you also
        accept the{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.
      </p>
      <p>
        See also <Link href="/privacy">Privacy</Link> and{" "}
        <Link href="/content-policy">Songs and content</Link>.
      </p>
    </Policy>
  );
}
