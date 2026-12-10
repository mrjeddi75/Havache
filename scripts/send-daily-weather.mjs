/**
 * ارسال کارت صبحگاهی آب‌وهوا به بله/تلگرام — نسخه‌ی اجرایی Node (GitHub Actions).
 * منطق ساخت کارت در weather-core.mjs است (مشترک با Cloudflare Worker).
 */
import { readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchWeatherData, sendCardToChat } from "./weather-core.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

export {
  toFaDigits,
  fa,
  deg,
  weatherInfo,
  tipFor,
  buildCardSvg,
  buildCaption,
  buildForecastCardSvg,
  buildForecastCaption,
  buildAlertCardSvg,
  buildAlertCaption,
  computeAlerts,
  pickDaily,
  formatDateLabel,
  pickRestOfDay,
  assembleData,
  fetchWeatherData,
  sendCardToChat,
  classifyText,
  HELP_TEXT,
} from "./weather-core.mjs";

/** فونت‌های TTF وزیرمتن را پیدا می‌کند (نسخه‌ی معمولی تا ارقام URL لاتین بمانند) */
export function findFonts() {
  const candidates = [
    join(ROOT, "node_modules", "vazirmatn", "fonts", "ttf"),
    join(
      ROOT,
      "node_modules",
      "vazirmatn",
      "misc",
      "Farsi-Digits",
      "fonts",
      "ttf",
    ),
  ];
  for (const base of candidates) {
    if (existsSync(base)) {
      const fonts = readdirSync(base)
        .filter((f) => f.endsWith(".ttf"))
        .map((f) => join(base, f));
      if (fonts.length) return fonts;
    }
  }
  throw new Error("فونت وزیرمتن پیدا نشد؛ ابتدا npm install را اجرا کن.");
}

/** رندر SVG به PNG با resvg و فونت وزیرمتن */
export function renderPng(svg) {
  return import("@resvg/resvg-js").then(({ Resvg }) => {
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 1080 },
      font: {
        fontFiles: findFonts(),
        loadSystemFonts: false,
        defaultFontFamily: "Vazirmatn",
      },
    });
    return resvg.render().asPng();
  });
}

/** کارت PNG را برای یک شهر می‌سازد */
export async function buildWeatherCard(city) {
  const { data, caption, svg } = await fetchWeatherData(city);
  const png = await renderPng(svg);
  return { data, png, caption };
}

async function main() {
  const token = process.env.BOT_TOKEN;
  const chatId = process.env.CHAT_ID;
  const city = process.env.WEATHER_CITY || "تهران";
  const apiBase = process.env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  const dryRun = process.env.DRY_RUN === "1";
  if (!dryRun && (!token || !chatId)) {
    console.log("BOT_TOKEN یا CHAT_ID تنظیم نشده است؛ بدون ارسال خارج شدم.");
    return;
  }
  const { data, png, caption } = await buildWeatherCard(city);
  if (dryRun) {
    const out = join(ROOT, "dist", "daily-weather-card.png");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
    console.log(
      `حالت آزمایشی: کارت در ${out} ذخیره شد (${png.length} بایت). ارسال انجام نشد.`,
    );
    return;
  }
  await sendCardToChat(token, apiBase, chatId, png, caption);
  console.log(`کارت آب‌و هوای ${data.city} با موفقیت ارسال شد.`);
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
