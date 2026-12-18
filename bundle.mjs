import fs from "node:fs";
const path = process.argv[2] || "/root/sat/sat_practice/questions.jsonl";
const lines = fs
  .readFileSync(path, "utf8")
  .trim()
  .split("\n")
  .filter((line) => JSON.parse(line).section === "reading_and_writing");
if (!lines.length) throw new Error("No English questions found");
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/english.jsonl", lines.join("\n") + "\n");
console.log("Bundled", lines.length, "Reading and Writing questions");
