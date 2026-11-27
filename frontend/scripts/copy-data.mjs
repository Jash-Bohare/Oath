// Copies the real replay results into public/data and writes a manifest (index.json).
// Source of truth: demo/results/*.json (written by script/demo/Replay.s.sol) and demo/swaps/<window>.json
// (the real mainnet swaps each window replays). Nothing here is invented: if a file is missing, the build fails.
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..");
const resultsDir = join(root, "demo", "results");
const swapsDir = join(root, "demo", "swaps");
const outDir = resolve(here, "..", "public", "data");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const runs = [];
for (const file of readdirSync(resultsDir).filter((f) => f.endsWith(".json")).sort()) {
  const result = JSON.parse(readFileSync(join(resultsDir, file), "utf8"));
  if (result.mode !== "price") continue; // amount-mode runs are a robustness check, not shown on the page
  const swapsFile = join(swapsDir, `${result.window}.json`);
  if (!existsSync(swapsFile)) throw new Error(`missing swap source for ${file}: ${swapsFile}`);
  const swaps = JSON.parse(readFileSync(swapsFile, "utf8"));
  copyFileSync(join(resultsDir, file), join(outDir, file));
  runs.push({
    file,
    window: result.window,
    strategy: result.strategy,
    fromBlock: swaps.fromBlock,
    toBlock: swaps.toBlock,
    swaps: swaps.count,
  });
}
if (runs.length === 0) throw new Error("no price-mode results found in demo/results");

writeFileSync(join(outDir, "index.json"), JSON.stringify({ runs }, null, 2));
console.log(`copied ${runs.length} runs to public/data`);
