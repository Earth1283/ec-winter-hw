import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

export async function testServer(mode = "test") {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ec-test-"));
  let server,
    port = "0";
  async function start() {
    server = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        NODE_ENV: mode,
        EC_PRIVATE: folder,
        PORT: port,
        SECURE_COOKIES: "0",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    for await (const line of createInterface({ input: server.stdout })) {
      const match = line.match(/on 127\.0\.0\.1:(\d+) with/);
      if (match) {
        port = match[1];
        return;
      }
    }
    throw Error("Server failed to start");
  }
  async function stop() {
    if (server?.exitCode === null && server.signalCode === null) {
      server.kill();
      await once(server, "exit");
    }
  }
  async function close() {
    await stop();
    fs.rmSync(folder, { recursive: true, force: true });
  }
  try {
    await start();
    return { baseURL: "http://127.0.0.1:" + port, folder, start, stop, close };
  } catch (err) {
    await close();
    throw err;
  }
}
