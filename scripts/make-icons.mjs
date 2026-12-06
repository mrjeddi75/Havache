/**
 * ساخت آیکن‌های PWA و تصویر Open Graph به‌صورت قطعی و بدون وابستگی خارجی.
 * هر بار در build اجرا می‌شود؛ PNGها خروجی بیلدند و در Git ذخیره نمی‌شوند.
 *
 * طرح: پس‌زمینه‌ی گرادیان آبی برند + خورشید نارنجی + ابر سفید (هماهنگ با favicon).
 */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

/* ---------- کدگذار PNG (RGBA-8) ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePng(width, height, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const rowSize = width * 4;
  const raw = Buffer.alloc((rowSize + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (rowSize + 1)] = 0; // filter: none
    Buffer.from(pixels.buffer, pixels.byteOffset + y * rowSize, rowSize).copy(raw, y * (rowSize + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------- بوم پیکسلی ---------- */

function createCanvas(width, height) {
  return { width, height, px: new Uint8Array(width * height * 4) };
}

function setPx(cv, x, y, [r, g, b, a = 255]) {
  if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return;
  const i = (y * cv.width + x) * 4;
  cv.px[i] = r;
  cv.px[i + 1] = g;
  cv.px[i + 2] = b;
  cv.px[i + 3] = a;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
}

function fillGradientV(cv, top, bottom) {
  for (let y = 0; y < cv.height; y++) {
    const color = mix(top, bottom, y / (cv.height - 1));
    for (let x = 0; x < cv.width; x++) setPx(cv, x, y, color);
  }
}

function fillCircle(cv, cx, cy, r, color) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(cv, x, y, color);
    }
  }
}

function fillRoundedRect(cv, x0, y0, x1, y1, radius, color) {
  const r2 = radius * radius;
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
    for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      const cx = Math.max(x0 + radius, Math.min(x1 - radius, x));
      const cy = Math.max(y0 + radius, Math.min(y1 - radius, y));
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(cv, x, y, color);
    }
  }
}

/* ---------- طرح برند: خورشید + ابر ---------- */

const BRAND_BLUE_TOP = [30, 111, 217]; // #1e6fd9
const BRAND_BLUE_BOTTOM = [47, 122, 222]; // #2f7ade
const SUN = [245, 166, 35]; // #F5A623
const CLOUD = [255, 255, 255];

/** خورشید و ابر را در مربعی به ضلع S می‌کشد؛ contentScale اندازه‌ی طرح را کنترل می‌کند */
function drawSunCloud(cv, cx, cy, size, alpha = 255) {
  const s = size;
  const sun = [...SUN, alpha];
  const cloud = [...CLOUD, alpha];
  // خورشید، بالا-چپ
  fillCircle(cv, cx - 0.22 * s, cy - 0.26 * s, 0.2 * s, sun);
  // ابر: دو دایره + بدنه‌ی گرد
  fillCircle(cv, cx - 0.1 * s, cy + 0.02 * s, 0.22 * s, cloud);
  fillCircle(cv, cx + 0.18 * s, cy - 0.02 * s, 0.17 * s, cloud);
  fillRoundedRect(cv, cx - 0.32 * s, cy + 0.02 * s, cx + 0.35 * s, cy + 0.24 * s, 0.11 * s, cloud);
}

/** آیکن مربعی با گوشه‌های گرد (purpose: any) */
function roundCorners(cv, radius) {
  const r2 = radius * radius;
  for (let y = 0; y < radius; y++) {
    for (let x = 0; x < radius; x++) {
      const dx = radius - 1 - x;
      const dy = radius - 1 - y;
      if (dx * dx + dy * dy > r2) {
        // چهار گوشه
        for (const [px, py] of [
          [x, y],
          [cv.width - 1 - x, y],
          [x, cv.height - 1 - y],
          [cv.width - 1 - x, cv.height - 1 - y],
        ]) {
          const i = (py * cv.width + px) * 4;
          cv.px[i + 3] = 0;
        }
      }
    }
  }
}

function squareIcon(size, { rounded, contentScale }) {
  const cv = createCanvas(size, size);
  fillGradientV(cv, BRAND_BLUE_TOP, BRAND_BLUE_BOTTOM);
  drawSunCloud(cv, size / 2, size / 2, size * contentScale);
  if (rounded) roundCorners(cv, Math.round(size * 0.2));
  return cv;
}

function ogImage() {
  const cv = createCanvas(1200, 630);
  fillGradientV(cv, BRAND_BLUE_TOP, [74, 155, 232]); // #4a9be8
  // دایره‌های تزئینی نیمه‌شفاف، هماهنگ با کارت اشتراک‌گذاری
  for (const [cx, cy, r] of [
    [980, 120, 330],
    [120, 560, 380],
    [600, 315, 460],
  ]) {
    const color = [255, 255, 255, 18];
    fillCircle(cv, cx, cy, r, color);
  }
  drawSunCloud(cv, 600, 300, 340);
  return cv;
}

/* ---------- تولید خروجی‌ها ---------- */

export function generateImages(distDir) {
  const files = {
    "icon-192.png": squareIcon(192, { rounded: true, contentScale: 0.95 }),
    "icon-512.png": squareIcon(512, { rounded: true, contentScale: 0.95 }),
    // maskable: تمام‌صفحه و بدون گوشه‌ی گرد؛ طرح در محدوده‌ی امن
    "icon-maskable-512.png": squareIcon(512, { rounded: false, contentScale: 0.62 }),
    // apple-touch-icon: مربع کاملاً بدون شفافیت
    "apple-touch-icon.png": squareIcon(180, { rounded: false, contentScale: 0.9 }),
    "og-image.png": ogImage(),
  };
  for (const [name, cv] of Object.entries(files)) {
    writeFileSync(join(distDir, name), encodePng(cv.width, cv.height, cv.px));
  }
}
