/** 238000 becomes "3:58". */
export function formatDuration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const names = new Intl.DisplayNames(["en"], { type: "language" });

/** The code for "nobody has said", as with most YouTube videos. */
export const unknownLanguage = "und";

/** "fil" becomes "Filipino". An unknown code is shown as it is. */
export const languageName = (code: string) => names.of(code) ?? code;
