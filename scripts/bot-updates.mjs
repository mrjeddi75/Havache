/**
 * ربات تعاملی هواچه — خواندن پیام‌های ورودی و پاسخ با کارت آب‌وهوا.
 *
 * با هر اجرا یک‌بار getUpdates می‌زند، به هر پیام پاسخ می‌دهد و سپس
 * پیام‌ها را ack می‌کند (offset) تا دوباره پردازش نشوند. اجرا توسط
 * GitHub Actions هر ۵ دقیقه (workflow «Bot updates») یا دستی.
 */
import { pathToFileURL } from "node:url";
import { buildWeatherCard, sendCardToChat } from "./send-daily-weather.mjs";

const HELP_TEXT = `سلام! من هواچه‌ام 🌤
نام هر شهری را بنویس تا کارت آب‌و هوایش را همین‌جا برایت بفرستم.

مثال: تبریز
می‌توانی چند شهر پشت سر هم بپرسی.

⏳ پاسخ‌ها ممکن است چند دقیقه طول بکشند.`;

/** نوع پیام کاربر را مشخص می‌کند */
export function classifyText(text) {
  const t = String(text ?? "").trim();
  if (!t) return { kind: "ignore" };
  if (t.startsWith("/")) return { kind: "help" };
  if (t.length > 60) return { kind: "help" };
  return { kind: "city", city: t };
}

async function baleCall(token, apiBase, method, body) {
  const response = await fetch(`${apiBase}${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  return response.json().catch(() => ({}));
}

/** به یک آپدیت پاسخ می‌دهد */
export async function processUpdate(update, token, apiBase) {
  const msg = update.message ?? update.edited_message;
  const chatId = msg?.chat?.id;
  const text = msg?.text;
  if (chatId == null || !text) return;
  const action = classifyText(text);
  if (action.kind === "ignore") return;
  if (action.kind === "help") {
    await baleCall(token, apiBase, "sendMessage", {
      chat_id: chatId,
      text: HELP_TEXT,
    });
    return;
  }
  try {
    const { data, png, caption } = await buildWeatherCard(action.city);
    await sendCardToChat(token, apiBase, chatId, png, caption);
    console.log(`کارت ${data.city} برای چت ${chatId} ارسال شد.`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`خطا برای «${action.city}»: ${detail}`);
    await baleCall(token, apiBase, "sendMessage", {
      chat_id: chatId,
      text: `نتوانستم «${action.city}» را پیدا کنم؛ نام شهر را دوباره بنویس. 🙏`,
    });
  }
}

async function main() {
  const token = process.env.BOT_TOKEN;
  const apiBase = process.env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  if (!token) {
    console.log("BOT_TOKEN تنظیم نشده است؛ بدون کار خارج شدم.");
    return;
  }

  const pending = await fetch(
    `${apiBase}${token}/getUpdates?limit=50&timeout=0`,
    { signal: AbortSignal.timeout(25000) },
  );
  const payload = await pending.json().catch(() => ({}));
  if (!pending.ok || payload.ok === false) {
    // اگر وب‌هوک فعال باشد getUpdates خطا می‌دهد — کاری برای انجام نیست
    console.log(
      `getUpdates جواب نداد (${pending.status})؛ احتمالاً وب‌هوک فعال است.`,
    );
    return;
  }
  const updates = payload.result ?? [];
  if (!updates.length) {
    console.log("پیام جدیدی نیست.");
    return;
  }

  let maxId = 0;
  for (const update of updates) {
    maxId = Math.max(maxId, update.update_id ?? 0);
    await processUpdate(update, token, apiBase);
  }
  // ack پیام‌های پردازش‌شده تا نوبت بعد دوباره نیایند
  await fetch(`${apiBase}${token}/getUpdates?offset=${maxId + 1}&limit=1`, {
    signal: AbortSignal.timeout(25000),
  });
  console.log(`${updates.length} پیام پردازش شد.`);
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
