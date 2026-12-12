// Menjalankan semua tests/unit/*.test.ts dengan pemuat TypeScript (Node 20+, tanpa glob shell).
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const files = readdirSync(new URL("./unit/", import.meta.url))
  .filter((f) => f.endsWith(".test.ts"))
  .sort()
  .map((f) => `tests/unit/${f}`);

const r = spawnSync(process.execPath, ["--import", "./tests/register.mjs", "--test", ...files], { stdio: "inherit" });
process.exit(r.status ?? 1);
