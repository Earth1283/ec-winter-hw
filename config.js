import path from "node:path";

export const production = process.env.NODE_ENV === "production";
export const host =
  production || process.env.NODE_ENV === "test" ? "127.0.0.1" : "0.0.0.0";
export const port = Number(process.env.PORT || 9004);
export const privateDir = path.resolve(
  process.env.EC_PRIVATE || (production ? "private/production" : "private"),
);
export const archive = path.resolve(
  process.env.EC_ARCHIVE || "data/english.jsonl",
);
for (const folder of ["dist", "public"]) {
  for (const location of [privateDir, archive]) {
    if (
      location === path.resolve(folder) ||
      location.startsWith(path.resolve(folder) + path.sep)
    )
      throw Error(
        "The question archive and account data must be outside public assets.",
      );
  }
}
