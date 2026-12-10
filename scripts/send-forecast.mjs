/**
 * ارسال کارت پیش‌بینی چندروزه به کانال هواچه — هر روز ساعت ۱۲ ظهر (ورک‌فلو).
 * منطق در weather-core.mjs است (مشترک با ربات و کارت روزانه).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildForecastCaption,
  buildForecastCardSvg,
  fetchForecastData,
  sendCardToChat,
} from "./weather-core.mjs";
import { renderPng } from "./send-daily-weather.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

async function main() {
  const token = process.env.BOT_TOKEN;
  const chatId = process.env.CHAT_ID;
  const city = process.env.WEATHER_CITY || "تبریز";
  const apiBase = process.env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  const dryRun = process.env.DRY_RUN === "1";
  if (!dryRun && (!token || !chatId)) {
    console.log("BOT_TOKEN یا CHAT_ID تنظیم نشده است؛ بدون ارسال خارج شدم.");
    return;
  }
  const fc = await fetchForecastData(city, 7);
  const png = await renderPng(buildForecastCardSvg(fc));
  const caption = buildForecastCaption(fc);
  if (dryRun) {
    const out = join(ROOT, "dist", "forecast-card.png");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
    console.log(
      `حالت آزمایشی: کارت در ${out} ذخیره شد (${png.length} بایت).\n${caption}`,
    );
    return;
  }
  await sendCardToChat(token, apiBase, chatId, png, caption);
  console.log(`کارت پیش‌بینی چندروزه‌ی ${fc.city} ارسال شد.`);
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
