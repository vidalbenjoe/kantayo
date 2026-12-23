// Writes .env.local from the running local Supabase. Never overwrites a file.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.local")) {
  console.log(
    ".env.local already exists. Nothing changed. Delete it to start again.",
  );
  process.exit(0);
}

let status;
try {
  const output = execSync("pnpm exec supabase status -o json", {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  status = JSON.parse(output.slice(output.indexOf("{")));
} catch {
  console.error("Local Supabase is not running. Run `pnpm db:start` first.");
  process.exit(1);
}

const values = {
  NEXT_PUBLIC_APP_URL: "http://localhost:3200",
  // The app passes this path on to SUPABASE_URL, so that phones and TVs on the
  // same Wi-Fi can reach the local database. See next.config.ts.
  NEXT_PUBLIC_SUPABASE_URL: "/supabase",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_URL: status.API_URL,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
  PAIRING_TOKEN_SECRET: randomBytes(32).toString("base64url"),
};
const missing = Object.keys(values).filter((name) => !values[name]);
if (missing.length > 0) {
  console.error(`Supabase did not report: ${missing.join(", ")}`);
  process.exit(1);
}
writeFileSync(
  ".env.local",
  Object.entries(values)
    .map(([name, value]) => `${name}=${value}\n`)
    .join(""),
);
console.log("Wrote .env.local for local development.");
