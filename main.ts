// The 3 A.M. Cheese Heist — one-image entry.
// Copies the bundled picture to the output folder as entry.png,
// refusing anything the gate would refuse (over 1 MiB, over 1024px,
// or not a whole PNG/JPEG).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || process.env.OUTPUT_DIR || "/output";
const MAX_BYTES = 1_048_576;
const MAX_DIM = 1024;

function jpegDimensions(buf: Buffer): { w: number; h: number } {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) throw new Error("malformed JPEG marker");
    const marker = buf[i + 1];
    const segLen = buf.readUInt16BE(i + 2);
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + segLen;
  }
  throw new Error("no JPEG frame header found");
}

const data = readFileSync(join(here, "entry.png"));
if (data.length > MAX_BYTES) throw new Error(`entry.png is ${data.length} bytes, over the 1 MiB cap`);

let size: { w: number; h: number };
if (data[0] === 0xff && data[1] === 0xd8) {
  size = jpegDimensions(data);
  if (data[data.length - 2] !== 0xff || data[data.length - 1] !== 0xd9) {
    throw new Error("entry.png JPEG is missing its end-of-image marker");
  }
} else if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
  size = { w: data.readUInt32BE(16), h: data.readUInt32BE(20) };
} else {
  throw new Error("entry.png is neither PNG nor JPEG");
}
if (size.w > MAX_DIM || size.h > MAX_DIM) throw new Error(`entry.png is ${size.w}x${size.h}, over the 1024 cap`);

mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, data);

// Prove the copy on disk is byte-identical to the bundled picture,
// so a short write can never slip a damaged image past the gate.
const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const copy = readFileSync(outPath);
if (copy.length !== data.length || digest(copy) !== digest(data)) {
  throw new Error("written entry.png does not match the bundled picture");
}
console.log(`wrote ${outPath} (${size.w}x${size.h}, ${data.length} bytes, sha256 ${digest(data)})`);
