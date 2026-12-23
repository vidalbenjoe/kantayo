// Phase 1 proof: a TV player for old browsers, controlled from a phone.
// Not part of the product and never deployed. See README.md.
import { createReadStream, readFileSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { build } from "vite";

const port = Number(process.env.TV_PROOF_PORT ?? 4185);
const root = import.meta.dirname;
const project = path.join(root, "../..");

let env;
try {
  env = Object.fromEntries(
    readFileSync(path.join(project, ".env.local"), "utf8")
      .split(/\r?\n/)
      .filter((line) => line.includes("="))
      .map((line) => [
        line.slice(0, line.indexOf("=")),
        line.slice(line.indexOf("=") + 1),
      ]),
  );
} catch {
  console.log("No .env.local. Run `pnpm db:start`, then `pnpm setup:env`.");
  process.exit(1);
}
const supabase = new URL(env.NEXT_PUBLIC_SUPABASE_URL);

await build({
  root,
  configFile: false,
  logLevel: "warn",
  publicDir: false,
  build: {
    target: "chrome63",
    outDir: path.join(root, "dist"),
    emptyOutDir: true,
    lib: {
      entry: path.join(root, "src/player.ts"),
      formats: ["iife"],
      name: "player",
      fileName: () => "player.js",
    },
  },
  define: { "process.env.NODE_ENV": '"production"' },
});

const font =
  "node_modules/@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2";
const files = {
  "/": [path.join(root, "player.html"), "text/html; charset=utf-8"],
  "/remote": [path.join(root, "remote.html"), "text/html; charset=utf-8"],
  "/player.js": [path.join(root, "dist/player.js"), "text/javascript"],
  "/song.mp3": [path.join(root, "song.mp3"), "audio/mpeg"],
  "/song.webm": [path.join(root, "song.webm"), "audio/webm"],
  "/lyrics.woff2": [path.join(project, font), "font/woff2"],
};

let state = { revision: 0, playing: true, sentAt: Date.now() };

async function broadcast() {
  const response = await fetch(
    new URL("/realtime/v1/api/broadcast", supabase),
    {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ topic: "tv-proof", event: "state", payload: state }],
      }),
    },
  );
  if (!response.ok) console.log(`Live message failed: ${response.status}`);
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 20_000) throw new Error("Too large");
  }
  return JSON.parse(body);
}

function json(response, value) {
  response.writeHead(200, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

const server = http.createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? "/", "http://x");
  try {
    if (request.method === "POST" && pathname === "/command") {
      const { playing } = await readJson(request);
      state = {
        revision: state.revision + 1,
        playing: playing === true,
        sentAt: Date.now(),
      };
      await broadcast().catch(() => console.log("Supabase is not reachable."));
      return json(response, { ok: true });
    }
    if (request.method === "POST" && pathname === "/result") {
      const result = await readJson(request);
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      await mkdir(path.join(root, "results"), { recursive: true });
      await writeFile(
        path.join(root, "results", name),
        JSON.stringify(result, null, 2),
      );
      console.log(`Saved results/${name}`);
      return response.writeHead(204).end();
    }
  } catch {
    return response.writeHead(400).end();
  }
  if (pathname === "/state") {
    return json(response, { ...state, now: Date.now() });
  }
  if (pathname === "/config") {
    return json(response, {
      key: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    });
  }

  const entry = files[pathname];
  if (!entry) return response.writeHead(404).end();
  const [file, type] = entry;
  const { size } = statSync(file);
  const headers = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
  if (!range) {
    response.writeHead(200, { ...headers, "Content-Length": size });
    return createReadStream(file).pipe(response);
  }
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
  if (start > end) return response.writeHead(416).end();
  response.writeHead(206, {
    ...headers,
    "Content-Length": end - start + 1,
    "Content-Range": `bytes ${start}-${end}/${size}`,
  });
  createReadStream(file, { start, end }).pipe(response);
});

// Windows Firewall often blocks other devices from reaching Docker directly, so
// pass the live connection through this server instead.
server.on("upgrade", (request, socket, head) => {
  if (!request.url?.startsWith("/realtime/v1/websocket")) {
    socket.destroy();
    return;
  }
  const upstream = net.connect(Number(supabase.port), supabase.hostname, () => {
    const headers = request.rawHeaders
      .map((value, at) => (at % 2 ? `${value}\r\n` : `${value}: `))
      .join("");
    upstream.write(`GET ${request.url} HTTP/1.1\r\n${headers}\r\n`);
    upstream.write(head);
    upstream.pipe(socket).pipe(upstream);
    console.log(`Live connection from ${request.socket.remoteAddress}`);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
});

server.on("error", (error) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.log("The proof is already running in another window. Use that one.");
  process.exit(0);
});
server.listen(port, () => {
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    if (/^vEthernet|WSL|Hyper-V/i.test(name)) continue;
    for (const { family, internal, address } of addresses ?? []) {
      if (family === "IPv4" && !internal && !address.startsWith("169.254.")) {
        console.log(`On the TV:    http://${address}:${port}`);
        console.log(`On the phone: http://${address}:${port}/remote`);
      }
    }
  }
  console.log("Keep this window open. Press Ctrl+C to stop.");
});
