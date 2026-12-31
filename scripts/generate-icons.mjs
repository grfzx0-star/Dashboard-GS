// Generates the PWA icons without any dependency: a minimal PNG encoder on top
// of node:zlib. Run with: node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [0x0f, 0x17, 0x2a];      // #0F172A (theme color)
const BAR = [0x38, 0xbd, 0xf8];     // #38BDF8
const BAR_ALT = [0x7d, 0xd3, 0xfc];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = c ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 2;   // colour type: RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const off = y * (width * 3 + 1);
    raw[off] = 0;  // filter: none
    pixels[y].copy(raw, off + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawIcon(size) {
  const rows = [];
  // Maskable safe zone: Android/Chrome crop to a circle of 80% diameter, so the
  // artwork must sit inside the middle ~56% of the square (22% padding per side).
  const pad = Math.round(size * 0.22);
  const inner = size - pad * 2;

  const barCount = 3;
  const gap = Math.round(inner * 0.08);
  const barWidth = Math.round((inner - gap * (barCount - 1)) / barCount);
  const baseline = size - pad;
  const heights = [0.45, 0.7, 1].map((f) => Math.round(inner * f));

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(size * 3);
    for (let x = 0; x < size; x++) {
      let colour = BG;
      for (let b = 0; b < barCount; b++) {
        const bx0 = pad + b * (barWidth + gap);
        const bx1 = bx0 + barWidth;
        const by0 = baseline - heights[b];
        if (x >= bx0 && x < bx1 && y >= by0 && y < baseline) {
          colour = b === barCount - 1 ? BAR : BAR_ALT;
        }
      }
      row[x * 3] = colour[0];
      row[x * 3 + 1] = colour[1];
      row[x * 3 + 2] = colour[2];
    }
    rows.push(row);
  }
  return encodePng(size, size, rows);
}

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  const file = `public/icons/icon-${size}.png`;
  writeFileSync(file, drawIcon(size));
  console.log(`[icons] ${file}`);
}
