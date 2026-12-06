import { weatherIconSvg } from "./icons.js";
import { toFaDigits } from "./faDigits.js";
import type { Category, IconKey } from "./weatherCodes.js";

export interface ShareCardData {
  city: string;
  region: string;
  temperature: number;
  feelsLike: number;
  condition: string;
  icon: IconKey;
  category: Category;
  max: number | null;
  min: number | null;
  humidity: number;
  wind: number;
  tip: string;
  dateText: string;
}

const WIDTH = 1080;
const HEIGHT = 1440;
// Isolates a number+unit so the bidi algorithm can't flip the ° to the wrong side.
const ltr = (value: string): string => `\u2066${value}\u2069`;

const FONT = 'Vazirmatn, Tahoma, "Segoe UI", sans-serif';

// Same family of colors as the hero card, so the image matches the site.
const GRADIENTS: Record<Category, [string, string]> = {
  sunny: ["#eb9f3d", "#4a9be8"],
  cloudy: ["#8b98ac", "#5c7a99"],
  fog: ["#8b98ac", "#5c7a99"],
  rain: ["#2f7ade", "#1c4d8f"],
  snow: ["#5cb3d1", "#2f7ade"],
  storm: ["#574a9e", "#241d4d"],
};

function loadIcon(icon: IconKey, size: number): Promise<HTMLImageElement> {
  const svg = weatherIconSvg(icon)
    .replace("<svg ", `<svg width="${size}" height="${size}" `)
    .replace(/currentColor/g, "#ffffff");
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("icon"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws a 1080x1440 branded weather card with Canvas and returns it as a PNG. */
export async function renderShareCard(d: ShareCardData): Promise<Blob> {
  try {
    await Promise.all([document.fonts.load(`700 40px Vazirmatn`), document.fonts.load(`400 40px Vazirmatn`)]);
  } catch {
    // fall back to the system font
  }

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");

  const [from, to] = GRADIENTS[d.category] ?? GRADIENTS.cloudy;
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, from);
  bg.addColorStop(1, to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.beginPath();
  ctx.arc(900, 220, 330, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(110, 1180, 400, 0, Math.PI * 2);
  ctx.fill();

  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = WIDTH / 2;

  const text = (value: string, y: number, size: number, weight: number, alpha = 1): void => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillText(value, cx, y);
  };

  text("هواچه", 112, 54, 700);
  text(d.dateText, 160, 32, 400, 0.85);

  text(d.city, 292, 88, 700);
  if (d.region) text(d.region, 342, 36, 400, 0.85);

  try {
    const icon = await loadIcon(d.icon, 320);
    ctx.drawImage(icon, cx - 160, 372, 320, 320);
  } catch {
    // the card still works without the icon
  }

  text(ltr(toFaDigits(`${Math.round(d.temperature)}°`)), 905, 210, 700);
  text(d.condition, 982, 58, 700);
  text(`دمای احساس‌شده: ${ltr(toFaDigits(`${Math.round(d.feelsLike)}°`))}`, 1034, 34, 400, 0.9);

  // Stats strip
  const stripX = 70;
  const stripY = 1070;
  const stripW = WIDTH - 140;
  const stripH = 136;
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundedRect(ctx, stripX, stripY, stripW, stripH, 34);
  ctx.fill();

  const range =
    d.max !== null && d.min !== null
      ? `${ltr(toFaDigits(`${Math.round(d.max)}°`))} / ${ltr(toFaDigits(`${Math.round(d.min)}°`))}`
      : "—";
  const stats = [
    { label: "بیشینه / کمینه", value: range },
    { label: "رطوبت", value: toFaDigits(`${Math.round(d.humidity)}٪`) },
    { label: "باد (km/h)", value: toFaDigits(`${Math.round(d.wind)}`) },
  ];
  const colW = stripW / stats.length;
  stats.forEach((s, i) => {
    const colCx = stripX + colW * i + colW / 2;
    ctx.font = `700 46px ${FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(s.value, colCx, stripY + 66);
    ctx.font = `400 26px ${FONT}`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(s.label, colCx, stripY + 108);
    if (i > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(stripX + colW * i - 1, stripY + 28, 2, stripH - 56);
    }
  });

  // Tip, wrapped to at most 2 lines
  ctx.font = `400 38px ${FONT}`;
  const tipLines = wrapLines(ctx, d.tip, WIDTH - 200).slice(0, 2);
  tipLines.forEach((line, i) => text(toFaDigits(line), 1272 + i * 54, 38, 400, 0.95));

  text("آب‌وهوای ساده و روشن", 1384, 28, 400, 0.8);
  ctx.direction = "ltr";
  text("mrjeddi75.github.io/Havache", 1418, 24, 400, 0.65);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("blob"))), "image/png");
  });
}

/** Opens the native share sheet with the image where supported (phones); otherwise downloads it. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return "shared"; // user closed the sheet
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
