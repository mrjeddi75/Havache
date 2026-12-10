/**
 * ارسال کارت روزانه برای مشترکان شخصی ربات (هر کدام شهر دنبال‌شده‌ی خودش).
 * فهرست مشترکان از Worker (GET /subscribers با کلید BOT_TOKEN) می‌آید.
 */
import { pathToFileURL } from "node:url";
import { sendCardToChat } from "./weather-core.mjs";
import { buildWeatherCard } from "./send-daily-weather.mjs";

const DEFAULT_WORKER_URL = "https://havache.mrjeddi75.workers.dev";

async function fetchSubscribers(token, workerUrl) {
  const response = await fetch(`${workerUrl.replace(/\/$/, "")}/subscribers`, {
    headers: { "x-bot-token": token },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    console.log(
      `فهرست مشترکان در دسترس نیست (${response.status}) — صرف‌نظر شد.`,
    );
    return [];
  }
  const body = await response.json().catch(() => ({}));
  if (!body.enabled) {
    console.log(
      "قابلیت اشتراک در Worker فعال نیست (KV متصل نشده) — صرف‌نظر شد.",
    );
    return [];
  }
  return Array.isArray(body.subscribers) ? body.subscribers.slice(0, 300) : [];
}

async function main() {
  const token = process.env.BOT_TOKEN;
  const apiBase = process.env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  const workerUrl = process.env.WORKER_URL || DEFAULT_WORKER_URL;
  const dryRun = process.env.DRY_RUN === "1";
  if (!dryRun && !token) {
    console.log("BOT_TOKEN تنظیم نشده است؛ بدون ارسال خارج شدم.");
    return;
  }
  const subscribers = await fetchSubscribers(token || "dry", workerUrl);
  if (!subscribers.length) {
    console.log("مشترکی ثبت نشده است.");
    return;
  }
  let sent = 0;
  for (const sub of subscribers) {
    try {
      const { data, png, caption } = await buildWeatherCard(sub.city);
      if (!dryRun)
        await sendCardToChat(token, apiBase, sub.chatId, png, caption);
      sent += 1;
      console.log(`کارت ${data.city} برای چت ${sub.chatId} ارسال شد.`);
    } catch (error) {
      console.error(
        `ارسال برای چت ${sub.chatId} (${sub.city}) نشد: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  console.log(`${sent} از ${subscribers.length} کارت شخصی ارسال شد.`);
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
