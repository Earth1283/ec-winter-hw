import { DatabaseSync, backup } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { privateDir } from "./config.js";

process.umask(0o077);
const db = new DatabaseSync(path.join(privateDir, "english.sqlite"), {
  readOnly: true,
});
const backups = path.join(privateDir, "backups");
fs.mkdirSync(backups, { recursive: true });
const folder = fs.mkdtempSync(
  path.join(backups, new Date().toISOString().replaceAll(":", "-") + "-"),
);
const file = path.join(folder, "english.sqlite");
try {
  await backup(db, file);
  const copy = new DatabaseSync(file);
  try {
    // Restoring must never reactivate a session that was signed out later.
    copy.exec("PRAGMA journal_mode=DELETE; DELETE FROM sessions;");
    if (copy.prepare("PRAGMA quick_check").get().quick_check !== "ok")
      throw Error("Backup failed SQLite integrity check.");
  } finally {
    copy.close();
  }
  console.log(file);
} catch (error) {
  fs.rmSync(folder, { recursive: true, force: true });
  throw error;
} finally {
  db.close();
}
