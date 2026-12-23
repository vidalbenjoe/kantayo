// Phase 1 spike. Serves the TV check page on the local network and saves results.
// Not part of the product and never deployed. Remove when ADR-0009 is settled.
import { createReadStream, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { WebSocketServer } from "ws";

const port = Number(process.env.TV_CHECK_PORT ?? 4180);
const root = import.meta.dirname;
const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/clicks.mp3": ["media/clicks.mp3", "audio/mpeg"],
  "/pattern.mp4": ["media/pattern.mp4", "video/mp4"],
  "/pattern.webm": ["media/pattern.webm", "video/webm"],
};

const server = http.createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/result") {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 50_000) return response.writeHead(413).end();
    }
    try {
      const result = JSON.parse(body);
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      await mkdir(path.join(root, "results"), { recursive: true });
      await writeFile(
        path.join(root, "results", name),
        JSON.stringify(result, null, 2),
      );
      console.log(`\nSaved results/${name}`);
      console.log(`  ${String(result.userAgent).slice(0, 200)}`);
      for (const [check, value] of Object.entries(result.checks ?? {})) {
        console.log(`  ${check}: ${String(value).slice(0, 200)}`);
      }
      return response.writeHead(204).end();
    } catch {
      return response.writeHead(400).end();
    }
  }

  const entry = files[new URL(request.url ?? "/", "http://x").pathname];
  if (!entry) return response.writeHead(404).end();
  const file = path.join(root, entry[0]);
  const { size } = statSync(file);
  const headers = { "Content-Type": entry[1], "Accept-Ranges": "bytes" };

  // TVs often refuse to play media without range support.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
  if (!range) {
    response.writeHead(200, { ...headers, "Content-Length": size });
    return createReadStream(file).pipe(response);
  }
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
  if (start > end) {
    return response
      .writeHead(416, { "Content-Range": `bytes */${size}` })
      .end();
  }
  response.writeHead(206, {
    ...headers,
    "Content-Length": end - start + 1,
    "Content-Range": `bytes ${start}-${end}/${size}`,
  });
  createReadStream(file, { start, end }).pipe(response);
});

function onStartError(error) {
  if (error.code !== "EADDRINUSE") throw error;
  console.log("TV check is already running in another window. Use that one.");
  process.exit(0);
}
server.on("error", onStartError);

const sockets = new WebSocketServer({ server, maxPayload: 1024 });
sockets.on("error", onStartError);
sockets.on("connection", (socket) =>
  socket.on("message", (message) => socket.send(message.toString())),
);

server.listen(port, () => {
  console.log("TV check is running. Open one of these on the TV:");
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    // Virtual adapters (WSL, Hyper-V) cannot be reached from a TV.
    if (/^vEthernet|WSL|Hyper-V/i.test(name)) continue;
    for (const { family, internal, address } of addresses ?? []) {
      if (family === "IPv4" && !internal && !address.startsWith("169.254.")) {
        console.log(`  http://${address}:${port}`);
      }
    }
  }
  console.log("The TV must be on the same network. Press Ctrl+C to stop.");
});
