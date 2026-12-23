import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

/** Gives the TV the app's colours, so they are defined in one place only. */
function colourTokens() {
  const css = readFileSync(path("./src/app/globals.css"), "utf8");
  const colours = css.match(/--color-[a-z-]+: #[0-9a-f]+;/g) ?? [];
  return `:root{${colours.join("")}}`;
}

// Builds the TV page into public/tv. See ADR-0014.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path("."), "NEXT_PUBLIC_");
  return {
    root: path("./src/tv"),
    base: "/tv/",
    publicDir: false,
    resolve: { alias: { "@": path("./src") } },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(
        env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      ),
      "process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      ),
    },
    plugins: [
      {
        name: "colour-tokens",
        enforce: "pre",
        transform: (code, id) =>
          id.endsWith("tv/styles.css")
            ? code.replace("@tokens;", colourTokens())
            : undefined,
      },
    ],
    build: {
      target: "chrome63",
      cssTarget: "chrome63",
      outDir: path("./public/tv"),
      emptyOutDir: true,
      modulePreload: false,
    },
  };
});
