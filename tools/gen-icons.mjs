import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function roundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function inHeart(x, y) {
  const lx = x + 0.22, rx = x - 0.22, hy = y + 0.08;
  const left = Math.hypot(lx, hy) < 0.28;
  const right = Math.hypot(rx, hy) < 0.28;
  const tip = y > -0.02 && y < 0.56 && Math.abs(x) < (0.56 - y) * 0.92;
  return left || right || tip;
}

function renderPNG(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const bg = [0x2c, 0x4e, 0x41];      // Deep pine felt
  const bgDark = [0x1f, 0x39, 0x2f];  // Vignette
  const ivory = [0xfb, 0xf9, 0xf4];
  const cream = [0xe8, 0xe2, 0xd4];
  const border = [0xc5, 0xbc, 0xa8];
  const red = [0xb8, 0x32, 0x27];
  const ink = [0x22, 0x20, 0x1d];

  const ss = 2;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let rAcc = 0, gAcc = 0, bAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const rad = Math.hypot(u - 0.5, v - 0.5);
          const t = Math.min(1, rad / 0.72);
          let col = [
            bg[0] + (bgDark[0] - bg[0]) * t * 0.6,
            bg[1] + (bgDark[1] - bg[1]) * t * 0.6,
            bg[2] + (bgDark[2] - bg[2]) * t * 0.6
          ];

          // Cascaded 3-card Klondike column stack
          const cards = [
            { cx: 0.42, cy: 0.38, fill: cream, accent: ink, kind: 'bar' },
            { cx: 0.50, cy: 0.50, fill: ivory, accent: red, kind: 'diamond' },
            { cx: 0.58, cy: 0.62, fill: ivory, accent: red, kind: 'heart' }
          ];
          for (const card of cards) {
            const dSh = roundedRect(u - 0.012, v - 0.016, card.cx, card.cy, 0.21, 0.24, 0.036);
            if (dSh < 0 && roundedRect(u, v, card.cx, card.cy, 0.21, 0.24, 0.036) >= 0) {
              col = [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6];
            }
            const d = roundedRect(u, v, card.cx, card.cy, 0.21, 0.24, 0.036);
            if (d < 0) {
              col = d > -0.012 ? border : card.fill;
              if (card.kind === 'bar') {
                const topStrip = roundedRect(u, v, card.cx, card.cy - 0.14, 0.14, 0.025, 0.01);
                if (topStrip < 0) col = [0x38, 0x57, 0x4a];
              } else if (card.kind === 'diamond') {
                const dm = Math.abs(u - (card.cx - 0.12)) + Math.abs(v - (card.cy - 0.14));
                if (dm < 0.042) col = ink;
              } else if (card.kind === 'heart') {
                const hx = (u - card.cx) / 0.18;
                const hy = (v - (card.cy + 0.01)) / 0.18;
                if (inHeart(hx, hy)) col = red;
                const pip = Math.abs(u - (card.cx - 0.12)) + Math.abs(v - (card.cy - 0.15));
                if (pip < 0.032) col = red;
              }
            }
          }

          rAcc += col[0]; gAcc += col[1]; bAcc += col[2];
        }
      }
      const off = y * (size * 3 + 1) + 1 + x * 3;
      raw[off] = Math.round(rAcc / (ss * ss));
      raw[off + 1] = Math.round(gAcc / (ss * ss));
      raw[off + 2] = Math.round(bAcc / (ss * ss));
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync(`icons/app-${n}.png`, renderPNG(n));
}
console.log('Generated solitaire icons: 180, 192, 512');
