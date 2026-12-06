// Funniest Screenshot On Your Phone — make.fun entry.
// Draws, pixel by pixel, a phone lock screen at 3:12 AM whose notifications
// pile up into chaos: the alarm goes off in 12 minutes, a job interview
// starts in 18 minutes, the bank balance is $0.42 and screen time is up 312%.
// Plain Node 22, zero dependencies, no network, no external files.
// Writes /output/entry.png (768 x 1024, well under the 1 MiB gate).

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 768;
const H = 1024;

// ---------------------------------------------------------------- canvas --
// RGBA buffer; all drawing goes through these helpers.
const px = new Uint8ClampedArray(W * H * 4);

function blend(x: number, y: number, r: number, g: number, b: number, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  const inv = 1 - a;
  px[i] = Math.round(r * a + px[i] * inv);
  px[i + 1] = Math.round(g * a + px[i + 1] * inv);
  px[i + 2] = Math.round(b * a + px[i + 2] * inv);
  px[i + 3] = 255;
}

function fillRect(x0: number, y0: number, x1: number, y1: number, c: [number, number, number], a = 1): void {
  for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) blend(x, y, c[0], c[1], c[2], a);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: [number, number, number], a = 1): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) blend(x, y, c[0], c[1], c[2], a);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: [number, number, number], a = 1): void {
  for (let y = Math.floor(cy - r - t); y <= Math.ceil(cy + r + t); y++) {
    for (let x = Math.floor(cx - r - t); x <= Math.ceil(cx + r + t); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (Math.abs(d - r) <= t / 2) blend(x, y, c[0], c[1], c[2], a);
    }
  }
}

function roundRect(x0: number, y0: number, x1: number, y1: number, r: number, c: [number, number, number], a: number): void {
  // Filled rounded rect: scan rows, shrink the span near the corners.
  for (let y = y0; y < y1; y++) {
    let xa = x0;
    let xb = x1;
    if (y < y0 + r) {
      const dy = y0 + r - y;
      const dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
      xa = x0 + r - dx;
      xb = x1 - r + dx;
    } else if (y >= y1 - r) {
      const dy = y - (y1 - r - 1);
      const dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
      xa = x0 + r - dx;
      xb = x1 - r + dx;
    }
    for (let x = xa; x < xb; x++) blend(x, y, c[0], c[1], c[2], a);
  }
}

function vline(x: number, y0: number, y1: number, c: [number, number, number], a = 1): void {
  for (let y = y0; y < y1; y++) blend(x, y, c[0], c[1], c[2], a);
}

function hline(x0: number, x1: number, y: number, c: [number, number, number], a = 1): void {
  for (let x = x0; x < x1; x++) blend(x, y, c[0], c[1], c[2], a);
}

// ------------------------------------------------------------------ font --
// 5x7 bitmap font, each glyph 7 rows of 5 bits ("#" = on).
const FONT: Record<string, string[]> = {
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "....#", "...#.", "....#", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  b: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "####."],
  c: [".....", ".....", ".###.", "#....", "#....", "#...#", ".###."],
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".###."],
  f: ["..##.", ".#...", ".#...", "####.", ".#...", ".#...", ".#..."],
  g: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#"],
  h: ["#....", "#....", "####.", "#...#", "#...#", "#...#", "#...#"],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  j: ["...#.", ".....", "..##.", "...#.", "...#.", "#..#.", ".##.."],
  k: ["#....", "#....", "#..#.", "#.#..", "##...", "#.#..", "#..#."],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  m: [".....", ".....", "##.#.", "#.#.#", "#.#.#", "#.#.#", "#.#.#"],
  n: [".....", ".....", "####.", "#...#", "#...#", "#...#", "#...#"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  p: [".....", ".....", "####.", "#...#", "#...#", "####.", "#...."],
  q: [".....", ".....", ".####", "#...#", "#...#", ".####", "....#"],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  s: [".....", ".....", ".####", "#....", ".###.", "....#", "####."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#...", "..##."],
  u: [".....", ".....", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  w: [".....", ".....", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  x: [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
  y: [".....", ".....", "#...#", "#...#", ".####", "....#", ".###."],
  z: [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####"],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  ",": [".....", ".....", ".....", ".....", ".##..", "..#..", ".#..."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "%": ["##..#", "##.#.", "....#", "...#.", "..#..", ".#...", "#..##"],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", ".###.", ".....", ".....", "....."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "...#.", "...#.", "..#..", ".#...", ".#...", "#...."],
  "•": [".....", ".....", ".##..", ".##..", ".....", ".....", "....."],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "&": [".##..", "#..#.", "#.#..", ".#...", "#.#.#", "#..#.", ".##.#"],
  '"': [".#.#.", ".#.#.", ".....", ".....", ".....", ".....", "....."],
  "@": [".###.", "#...#", "#.###", "#.#.#", "#.##.", "#....", ".###."],
  "#": [".#.#.", ".#.#.", "#####", ".#.#.", "#####", ".#.#.", ".#.#."],
  _: [".....", ".....", ".....", ".....", ".....", ".....", "#####"],
  "=": [".....", ".....", "#####", ".....", "#####", ".....", "....."],
  ";": [".....", ".##..", ".##..", ".....", ".##..", "..#..", ".#..."],
  "[": [".###.", ".#...", ".#...", ".#...", ".#...", ".#...", ".###."],
  "]": [".###.", "...#.", "...#.", "...#.", "...#.", "...#.", ".###."],
  "*": [".....", "#.#.#", ".###.", "#####", ".###.", "#.#.#", "....."],
  "<": ["...#.", "..#..", ".#...", "#....", ".#...", "..#..", "...#."],
  ">": [".#...", "..#..", "...#.", "....#", "...#.", "..#..", ".#..."],
};

// One glyph cell is 6 px wide (5 + 1 spacing) and 7 px tall at scale 1.
function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(x: number, y: number, s: string, scale: number, c: [number, number, number], a = 1): void {
  for (let ci = 0; ci < s.length; ci++) {
    const glyph = FONT[s[ci]] ?? FONT["?"];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits[col] === "#") {
          fillRect(x + ci * 6 * scale + col * scale, y + row * scale, x + ci * 6 * scale + (col + 1) * scale, y + (row + 1) * scale, c, a);
        }
      }
    }
  }
}

function drawTextCentered(cx: number, y: number, s: string, scale: number, c: [number, number, number], a = 1): void {
  drawText(cx - Math.floor(textWidth(s, scale) / 2), y, s, scale, c, a);
}

// ------------------------------------------------------------- png encode --
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0; // filter: none
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ scene --
const WHITE: [number, number, number] = [255, 255, 255];
const DIM: [number, number, number] = [214, 222, 238];
const FAINT: [number, number, number] = [168, 178, 200];
const AMBER: [number, number, number] = [255, 176, 32];
const RED: [number, number, number] = [255, 92, 92];

function drawBackground(): void {
  // Night-sky gradient: deep navy at top to a dusky violet at the bottom.
  for (let y = 0; y < H; y++) {
    const t = y / H;
    const r = Math.round(9 + 26 * t);
    const g = Math.round(13 + 22 * t);
    const b = Math.round(38 + 42 * t);
    hline(0, W, y, [r, g, b]);
  }
  // Stars.
  const stars: [number, number, number][] = [
    [60, 300, 2], [130, 210, 1], [330, 260, 1], [470, 320, 2],
    [560, 230, 1], [700, 260, 1], [90, 430, 1], [690, 430, 2],
    [40, 620, 1], [730, 600, 1], [180, 880, 1], [590, 900, 1], [380, 60, 1],
    [250, 90, 1], [520, 480, 1], [110, 760, 1], [660, 780, 2],
  ];
  for (const [sx, sy, sr] of stars) fillCircle(sx, sy, sr, WHITE, 0.75);
  // A sleepy moon, top right, clear of the big time digits.
  fillCircle(706, 92, 30, [240, 238, 214], 0.95);
  fillCircle(696, 84, 6, [206, 202, 176], 0.9);
  fillCircle(716, 102, 4, [206, 202, 176], 0.9);
}

function drawStatusBar(): void {
  drawText(28, 18, "3:12", 3, WHITE);
  // Signal bars.
  for (let i = 0; i < 4; i++) {
    fillRect(560 + i * 9, 34 - i * 4, 566 + i * 9, 34, WHITE);
  }
  drawText(600, 18, "5G", 3, WHITE);
  // Battery outline, nearly empty, red.
  const bx = 660;
  const by = 18;
  for (let x = bx; x < bx + 52; x++) {
    blend(x, by, WHITE, 0.9);
    blend(x, by + 16, WHITE, 0.9);
  }
  for (let y = by; y <= by + 16; y++) {
    blend(bx, y, WHITE, 0.9);
    blend(bx + 51, y, WHITE, 0.9);
  }
  fillRect(bx + 52, by + 5, bx + 56, by + 12, WHITE, 0.9);
  fillRect(bx + 3, by + 3, bx + 8, by + 14, RED); // 2% sliver
  drawText(724, 18, "2%", 2, RED);
}

function drawIcon(kind: "alarm" | "cal" | "bank" | "time" | "msg", x: number, y: number): void {
  // 44x44 rounded app icon.
  const col: [number, number, number] =
    kind === "alarm" ? AMBER : kind === "cal" ? [255, 255, 255] : kind === "bank" ? [96, 220, 130] : kind === "time" ? [120, 170, 255] : [96, 220, 130];
  roundRect(x, y, x + 44, y + 44, 11, col, 0.95);
  const ink: [number, number, number] = kind === "cal" ? [30, 30, 40] : [16, 20, 34];
  if (kind === "alarm") {
    ring(x + 22, y + 22, 13, 3, ink);
    vline(x + 22, y + 12, y + 22, ink);
    hline(x + 22, x + 30, y + 22, ink);
    fillRect(x + 16, y + 4, x + 20, y + 8, ink);
    fillRect(x + 24, y + 4, x + 28, y + 8, ink);
  } else if (kind === "cal") {
    fillRect(x + 10, y + 12, x + 34, y + 16, ink);
    drawText(x + 15, y + 20, "6", 3, ink);
  } else if (kind === "bank") {
    drawText(x + 13, y + 12, "$", 4, ink);
  } else if (kind === "time") {
    ring(x + 22, y + 22, 13, 3, ink);
    vline(x + 22, y + 12, y + 22, ink);
    hline(x + 22, x + 30, y + 22, ink);
  } else {
    // Speech bubble with three dots.
    fillCircle(x + 22, y + 22, 14, ink, 0.0); // placeholder keeps shape clear
    roundRect(x + 9, y + 11, x + 35, y + 31, 8, ink, 1);
    fillRect(x + 15, y + 29, x + 21, y + 36, ink);
    fillCircle(x + 16, y + 21, 2, col);
    fillCircle(x + 22, y + 21, 2, col);
    fillCircle(x + 28, y + 21, 2, col);
  }
}

function drawCard(y: number, h: number, accent: [number, number, number] | null): void {
  roundRect(30, y, W - 30, y + h, 22, [255, 255, 255], 0.16);
  if (accent) fillRect(30, y + 14, 36, y + h - 14, accent, 0.95);
}

function drawScene(): void {
  drawBackground();
  drawStatusBar();

  // Lock-screen date + the enormous time.
  drawTextCentered(W / 2, 74, "Tuesday, December 6", 3, DIM);
  drawTextCentered(W / 2, 108, "3:12", 22, WHITE);
  drawTextCentered(W / 2, 268, "and you are still awake", 3, FAINT);

  let y = 322;

  // Card 1 — the alarm. The punchline, big and first.
  drawCard(y, 138, AMBER);
  drawIcon("alarm", 52, y + 20);
  drawText(112, y + 18, "ALARM", 3, AMBER);
  drawText(112, y + 46, "Wake up in 12 minutes", 4, WHITE);
  drawText(112, y + 94, "3:24 AM  -  yes, really, 3:24 in the morning", 2, DIM);
  y += 138 + 14;

  // Card 2 — the job interview.
  drawCard(y, 108, null);
  drawIcon("cal", 52, y + 18);
  drawText(112, y + 16, "CALENDAR", 3, FAINT);
  drawText(112, y + 42, "Job interview in 18 minutes", 3, WHITE);
  drawText(112, y + 74, "Today 3:30 AM  -  bring coffee, not excuses", 2, DIM);
  y += 108 + 14;

  // Card 3 — the bank balance.
  drawCard(y, 108, null);
  drawIcon("bank", 52, y + 18);
  drawText(112, y + 16, "BANK", 3, FAINT);
  drawText(112, y + 42, "Balance alert: $0.42", 3, WHITE);
  drawText(112, y + 74, "That is not a typo. That is your money.", 2, DIM);
  y += 108 + 14;

  // Card 4 — screen time.
  drawCard(y, 108, null);
  drawIcon("time", 52, y + 18);
  drawText(112, y + 16, "SCREEN TIME", 3, FAINT);
  drawText(112, y + 42, "Screen time up 312% this week", 3, WHITE);
  drawText(112, y + 74, "Your phone is worried about you.", 2, DIM);
  y += 108 + 14;

  // Card 5 — Mom.
  drawCard(y, 108, null);
  drawIcon("msg", 52, y + 18);
  drawText(112, y + 16, "MESSAGES  -  Mom", 3, FAINT);
  drawText(112, y + 42, "are you awake", 3, WHITE);
  drawText(112, y + 74, "it is 3 AM. go to sleep. love, mom", 2, DIM);
  y += 108 + 14;

  // Bottom hint + home indicator.
  drawTextCentered(W / 2, y + 6, "Swipe up to open", 2, FAINT);
  roundRect(W / 2 - 70, H - 26, W / 2 + 70, H - 19, 4, WHITE, 0.9);
}

// -------------------------------------------------------------------- main --
function main(): void {
  drawScene();
  const png = encodePng();
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.png", png);
  console.log(`wrote /output/entry.png ${W}x${H} ${png.length} bytes`);
}

main();
