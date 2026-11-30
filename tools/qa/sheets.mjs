// Tiles the frames from frames.mjs into one sheet per zone: two items per row, three frames per item
// (on the plate, under the press, just after the break). Needs ffmpeg on the PATH.
// Use: node tools/qa/sheets.mjs <framesDir> <outDir>
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const [src, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const byZone = new Map();
for (const f of readdirSync(src)) { const m = f.match(/^z(-?\d+)-([a-z0-9]+)-1\.jpg$/); if (m) (byZone.get(m[1]) ?? byZone.set(m[1], []).get(m[1])).push(m[2]); }
const W = 195, H = 380;
for (const [zone, ids] of [...byZone].sort((a, b) => Number(a[0]) - Number(b[0]))) {
  ids.sort();
  const inputs = [], layout = [];
  ids.forEach((id, i) => { for (let k = 0; k < 3; k++) { inputs.push("-i", join(src, `z${zone}-${id}-${k + 1}.jpg`)); layout.push(`${((i % 2) * 3 + k) * W + (i % 2) * 12}_${Math.floor(i / 2) * (H + 8)}`); } });
  const n = ids.length * 3;
  const filter = Array.from({ length: n }, (_, i) => `[${i}:v]scale=${W}:${H}[s${i}]`).join(";") + ";" + Array.from({ length: n }, (_, i) => `[s${i}]`).join("") + `xstack=inputs=${n}:layout=${layout.join("|")}:fill=white`;
  const file = join(out, `zone${zone}.jpg`);
  execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", filter, "-q:v", "4", file]);
  console.log(file, ids.join(" "));
}
