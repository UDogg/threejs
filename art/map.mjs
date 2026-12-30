// Works out the ready-made map of outcomes for the three-body page.
//   node art/map.mjs <part> <parts> <out.json>
// and join the parts with art/map.py.
// One quarter is enough: the two resting bodies are equal, so the rest mirrors it.
import { writeFileSync } from "node:fs";
import { outcome } from "../src/lib/threebody.js";

const W = 320, H = 200;
const [part, parts, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const rows = [];
for (let j = part; j < H; j += parts) rows.push([j, Array.from({ length: W }, (_, i) => outcome(((i + 0.5) / W) * 1.6, ((j + 0.5) / H) * 1).map((v) => +v.toFixed(2)))]);
writeFileSync(out, JSON.stringify(rows));
