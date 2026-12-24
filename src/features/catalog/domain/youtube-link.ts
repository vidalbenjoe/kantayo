const link =
  /(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s]*/i;
const id = /^[A-Za-z0-9_-]{11}$/;

export const looksLikeYouTube = (text: string) => link.test(text);

/** Finds the video in a pasted link, or in the message that a phone shares. */
export function youtubeVideoId(text: string): string | null {
  const found = link.exec(text)?.[0];
  if (!found) return null;
  let url: URL;
  try {
    url = new URL(/^https?:/i.test(found) ? found : `https://${found}`);
  } catch {
    return null;
  }
  const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
  const candidate = url.hostname.endsWith("youtu.be")
    ? first
    : ["shorts", "embed", "live", "v"].includes(first)
      ? second
      : (url.searchParams.get("v") ?? "");
  return id.test(candidate) ? candidate : null;
}

/** Finds the playlist in a link. YouTube's own mixes are made up per person. */
export function youtubePlaylistId(text: string): string | null {
  const found = link.exec(text)?.[0];
  const list = /[?&]list=([A-Za-z0-9_-]{10,64})(?![A-Za-z0-9_-])/.exec(
    found ?? "",
  )?.[1];
  return list && !list.startsWith("RD") ? list : null;
}
