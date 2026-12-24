/** Enough of a file's beginning to recognise it. */
export const sniffLength = 4096;

const startsWith = (bytes: Uint8Array, at: number, ...expected: number[]) =>
  expected.every((byte, index) => bytes[at + index] === byte);
const hasText = (bytes: Uint8Array, at: number, text: string) =>
  startsWith(bytes, at, ...[...text].map((letter) => letter.charCodeAt(0)));

/**
 * Whether a file really is what it claims, judged by its content. Names and
 * types sent by a browser prove nothing.
 */
export function isReally(mimeType: string, bytes: Uint8Array): boolean {
  switch (mimeType) {
    case "video/mp4":
      return hasText(bytes, 4, "ftyp");
    case "video/webm":
    case "audio/webm":
      // Matroska files begin alike, and name their kind shortly after.
      return (
        startsWith(bytes, 0, 0x1a, 0x45, 0xdf, 0xa3) &&
        new TextDecoder("latin1").decode(bytes.slice(0, 64)).includes("webm")
      );
    case "audio/mpeg":
      return (
        hasText(bytes, 0, "ID3") ||
        // A frame of MPEG layer 3, without a tag before it
        (bytes[0] === 0xff && (bytes[1]! & 0xe6) === 0xe2)
      );
    case "image/jpeg":
      return startsWith(bytes, 0, 0xff, 0xd8, 0xff);
    case "image/png":
      return startsWith(bytes, 0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a);
    case "image/webp":
      return hasText(bytes, 0, "RIFF") && hasText(bytes, 8, "WEBP");
    default:
      return false;
  }
}
