import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { removeTestData } from "../accounts";

export const baseUrl = "http://localhost:3202";

/** Starts the production build once for all API tests. */
export default async function setup() {
  if (!existsSync(".next/BUILD_ID")) throw new Error("Run `pnpm build` first.");
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", "3202"],
    {
      stdio: ["ignore", "ignore", "inherit"],
      // Vitest sets "test", and Next.js then skips .env.local.
      env: { ...process.env, NODE_ENV: "production" },
    },
  );
  for (let attempt = 0; attempt < 60; attempt++) {
    const ready = await fetch(`${baseUrl}/unsupported.html`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) {
      // After all files, as they run side by side and share the database.
      return () => {
        server.kill();
        removeTestData();
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  server.kill();
  throw new Error("The app did not start.");
}
