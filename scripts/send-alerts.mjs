/**
 * بررسی هشدارهای آب‌وهوا و ارسال به کانال هواچه (در صورت وجود هشدار).
 * هشدار تکراری همان روز دوباره فرستاده نمی‌شود (state در فایل کش).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  buildAlertCaption,
  buildAlertCardSvg,
  fetchCityAlerts,
  sendCardToChat,
} from "./weather-core.mjs";
import { renderPng } from "./send-daily-weather.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function tehranToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
  }).format(new Date());
}

async function main() {
  const token = process.env.BOT_TOKEN;
  const chatId = process.env.CHAT_ID;
  const city = process.env.WEATHER_CITY || "تبریز";
  const apiBase = process.env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  const dryRun = process.env.DRY_RUN === "1";
  const stateFile =
    process.env.ALERTS_STATE_FILE || join(ROOT, "dist", "alerts-state.json");

  const result = await fetchCityAlerts(city);
  if (!result.alerts.length) {
    console.log(`هشداری برای ${result.city} نیست.`);
    return;
  }
  const hash = createHash("sha256")
    .update(JSON.stringify(result.alerts))
    .digest("hex");
  const today = tehranToday();
  if (existsSync(stateFile)) {
    try {
      const state = JSON.parse(readFileSync(stateFile, "utf8"));
      if (state.date === today && state.hash === hash) {
        console.log(
          "همین هشدارها امروز قبلاً ارسال شده‌اند — از ارسال دوم صرف‌نظر شد.",
        );
        return;
      }
    } catch {
      /* state خراب — دوباره می‌فرستیم */
    }
  }
  if (!dryRun && (!token || !chatId)) {
    console.log("BOT_TOKEN یا CHAT_ID تنظیم نشده است؛ بدون ارسال خارج شدم.");
    return;
  }
  const png = await renderPng(buildAlertCardSvg(result));
  const caption = buildAlertCaption(result);
  if (dryRun) {
    const out = join(ROOT, "dist", "alerts-card.png");
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
    console.log(
      `حالت آزمایشی: کارت هشدار در ${out} ذخیره شد (${png.length} بایت).\n${caption}`,
    );
  } else {
    await sendCardToChat(token, apiBase, chatId, png, caption);
    console.log(
      `هشدارهای ${result.city} ارسال شد (${result.alerts.length} مورد).`,
    );
  }
  mkdirSync(dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, JSON.stringify({ date: today, hash }));
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
