import type { Metadata } from "next";
import { Policy } from "../policy";

export const metadata: Metadata = {
  title: "Privacy",
  robots: { index: false },
};

export default function PrivacyPage() {
  return (
    <Policy title="Privacy">
      <h2>What we keep</h2>
      <ul>
        <li>
          The name you type. Everyone in the room sees it, also on the TV.
        </li>
        <li>
          The rooms you joined, and the songs you reserved, sang or saved.
        </li>
        <li>
          A random identity for your browser, kept in a cookie, so that you stay
          in the room after a refresh. It holds no email address or phone
          number.
        </li>
        <li>
          A scrambled form of your internet address, for a short time, to stop
          people from guessing room PINs.
        </li>
      </ul>
      <p>
        Kantayo does not record your voice, and does not use your microphone.
      </p>
      <h2>YouTube</h2>
      <p>
        When you search YouTube in Kantayo, our server sends your words to
        Google, without your name. When a video plays, the TV loads it from
        YouTube, and Google may collect information about that device. Kantayo
        uses YouTube API Services. See the{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.
      </p>
      <h2>Your choices</h2>
      <ul>
        <li>
          Clearing your browser&apos;s data for Kantayo ends your access to your
          rooms and favourites on that device.
        </li>
        <li>
          How long we keep the rest, and how to ask us to delete it, will be
          stated here before Kantayo opens to the public.
        </li>
      </ul>
    </Policy>
  );
}
