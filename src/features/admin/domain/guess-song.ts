const noise =
  /\b(karaoke|videoke|instrumental|minus one|lyrics?|lyric video|official|hd|hq|4k|version|with|no vocals?|backing track|key|cover)\b/i;

const tidy = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/^[\s"'“”‘’|·:-]+|[\s"'“”‘’|·:-]+$/g, "")
    .trim();

/**
 * Reads a title and artist out of a video's name, such as "ULAN - Koro (HD
 * Karaoke)". Only a proposal: nothing says which of the two comes first, so a
 * person checks every one.
 */
export function guessSong(name: string): { title: string; artist: string } {
  let rest = name
    // Brackets that speak of the video, not of the song
    .replace(/[([{][^)\]}]*[)\]}]/g, (part) => (noise.test(part) ? " " : part))
    .split("|")
    .map(tidy)
    .filter(Boolean)[0];
  if (!rest) return { title: tidy(name), artist: "" };

  const style =
    /^(.*?)[\s,-]*\b(?:in the style of|as popularized by|made popular by|originally by|popularized by)\b\s*:?\s*(.+)$/i.exec(
      rest,
    );
  if (style) return { title: clean(style[1]!), artist: clean(style[2]!) };

  rest = rest.replace(/[–—]/g, "-");
  const parts = rest
    .split(/\s+-+\s+/)
    .map(clean)
    .filter(Boolean);
  if (parts.length > 1) return { title: parts[0]!, artist: parts[1]! };
  const by = /^(.+?)\s+by\s+(.+)$/i.exec(rest);
  if (by) return { title: clean(by[1]!), artist: clean(by[2]!) };
  return { title: parts[0] ?? tidy(name), artist: "" };
}

/** Takes away words about the video at the end, but never all of the text. */
function clean(text: string) {
  let words = tidy(text).split(" ");
  while (words.length > 1 && noise.test(words[words.length - 1]!)) {
    words = words.slice(0, -1);
  }
  const left = tidy(words.join(" "));
  return /^(karaoke|videoke|instrumental|lyrics?)$/i.test(left) ? "" : left;
}

/** Text for one cell of a CSV file. */
export const csvCell = (text: string) =>
  `"${text.replace(/\s+/g, " ").replaceAll('"', '""')}"`;
