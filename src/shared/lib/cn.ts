import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach the merger about our own text sizes, or it treats them as colours.
const merge = extendTailwindMerge({
  extend: {
    theme: { text: ["tv-body", "tv-title", "tv-lyrics", "tv-pin"] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
