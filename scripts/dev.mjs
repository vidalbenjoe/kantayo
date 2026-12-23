// Runs the app and rebuilds the TV page whenever its source changes.
import { spawn } from "node:child_process";

const run = (...args) =>
  spawn(process.execPath, args, { stdio: "inherit" }).on("exit", (code) =>
    process.exit(code ?? 0),
  );
const children = [
  run(
    "node_modules/vite/bin/vite.js",
    "build",
    "--watch",
    "-c",
    "vite.tv.config.mts",
  ),
  run("node_modules/next/dist/bin/next", "dev", "-p", "3200"),
];
process.on("exit", () => children.forEach((child) => child.kill()));
