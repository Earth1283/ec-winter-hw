import { testServer } from "./test-server.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";

const server = await testServer();
try {
  for (const test of [
    "check-bonus",
    "check-irt",
    "check-api",
    "check",
    "check-accounts",
    "check-workpad",
    "check-production",
  ]) {
    const child = spawn(process.execPath, [test + ".mjs"], {
      stdio: "inherit",
      env: { ...process.env, EC_TEST_URL: server.baseURL },
    });
    const [code] = await once(child, "exit");
    if (code !== 0) throw Error(test + " failed");
  }
} finally {
  await server.close();
}
