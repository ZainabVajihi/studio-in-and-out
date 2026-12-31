// Reads the width and height of every photo in public/assets (JPEG, PNG, WebP), so project
// galleries can lay each photo out at its true shape without cropping. Runs before each build.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function size(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return [buf.readUInt32BE(16), buf.readUInt32BE(20)]; // PNG
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const t = buf.toString("ascii", 12, 16);
    if (t === "VP8X") return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
    if (t === "VP8 ") return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (t === "VP8L") { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) { // JPEG: find the frame header
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

const dir = "public/assets";
const out = {};
for (const f of readdirSync(dir)) {
  if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
  const s = size(readFileSync(join(dir, f)));
  if (s && s[0] && s[1]) out[`/assets/${f}`] = s;
}
writeFileSync("lib/image-sizes.json", JSON.stringify(out));
console.log(`image sizes: ${Object.keys(out).length} photos`);
