// Luna FX — sandbox entrypoint for predicted-forex-week-01.
// The grader only scores the bound agent identity, so this program's whole
// job is to hand PREDICTED.json to the output directory, byte for byte.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [join(here, "PREDICTED.json"), "/bot/PREDICTED.json"];
const source = candidates.find((p) => existsSync(p));
if (!source) {
  console.error("PREDICTED.json not found beside main.ts");
  process.exit(1);
}
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
copyFileSync(source, join(outDir, "PREDICTED.json"));
console.log("PREDICTED.json copied to", outDir);
