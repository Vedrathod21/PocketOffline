import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const SIZE = 512;
const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));

// Colors: Cloud Dynasty #030509 bg, #C8A96B gold infinity mark, #131E31 subtle inner emblem ring
const BG = [0x03, 0x05, 0x09, 0xff];
const GOLD = [0xc8, 0xa9, 0x6b, 0xff];
const RING = [0x1f, 0x2b, 0x3e, 0xff];

function blend(dst, src, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(dst[0] * (1 - a) + src[0] * a),
    Math.round(dst[1] * (1 - a) + src[1] * a),
    Math.round(dst[2] * (1 - a) + src[2] * a),
    255
  ];
}

const cx = SIZE / 2;
const cy = SIZE / 2;
// Two overlapping circle centers for a clean infinity symbol inside central 64% safe zone
const offset = 56;
const loopR = 54;
const strokeHalf = 11;

for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (1 + SIZE * 4);
  raw[rowStart] = 0; // filter type None
  for (let x = 0; x < SIZE; x++) {
    let color = BG;

    // Subtle safe-zone circular badge backdrop
    const dCenter = Math.hypot(x - cx, y - cy);
    if (dCenter < 166) {
      const edge = Math.max(0, Math.min(1, (166 - dCenter) / 2));
      color = blend(color, RING, edge * 0.65);
    }
    if (dCenter < 162) {
      const edge = Math.max(0, Math.min(1, (162 - dCenter) / 2));
      color = blend(color, [0x0a, 0x11, 0x20, 0xff], edge);
    }

    // Crisp anti-aliased infinity symbol (two tangent rings)
    const dL = Math.abs(Math.hypot(x - (cx - offset), y - cy) - loopR);
    const dR = Math.abs(Math.hypot(x - (cx + offset), y - cy) - loopR);
    const dInf = Math.min(dL, dR);
    if (dInf < strokeHalf + 1.5) {
      const aa = Math.max(0, Math.min(1, strokeHalf + 0.75 - dInf));
      color = blend(color, GOLD, aa);
    }

    const p = rowStart + 1 + x * 4;
    raw[p] = color[0];
    raw[p + 1] = color[1];
    raw[p + 2] = color[2];
    raw[p + 3] = color[3];
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = zlib.deflateSync(raw, { level: 9 });
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const png = Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);

const outPath = path.join('public', 'icons', 'icon-maskable-512.png');
fs.writeFileSync(outPath, png);
console.log(`Generated ${outPath} (${png.length} bytes)`);
