/**
 * ربات تعاملی هواچه روی Cloudflare Workers — پاسخ فوری با کارت آب‌وهوا.
 *
 * مسیرها:
 *   GET  /activate    → فعال‌سازی وب‌هوک بله (setWebhook با توکن موجود در env)
 *   GET  /deactivate  → برداشتن وب‌هوک
 *   POST /            → دریافت آپدیت‌های بله و پاسخ با کارت شهر / پیام راهنما
 *
 * تنظیم: Secret «BOT_TOKEN» را در Worker اضافه کنید و یک‌بار /activate را باز کنید.
 * منطق کارت از scripts/weather-core.mjs (مشترک با ارسال روزانه) می‌آید.
 */
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import wasmModule from "@resvg/resvg-wasm/index_bg.wasm";
import {
  classifyText,
  fetchWeatherData,
  sendCardToChat,
  HELP_TEXT,
} from "weather-core";

const FONT_URLS = [
  "https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/fonts/ttf/Vazirmatn-Regular.ttf",
  "https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/fonts/ttf/Vazirmatn-Bold.ttf",
];

/** دریافت فونت با کش (فونت‌ها فقط یک‌بار از CDN می‌آیند) — Uint8Array چون resvg-wasm بافر خام را نمی‌پذیرد */
async function cachedFontBytes(url) {
  const cache = caches.default;
  const hit = await cache.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok) throw new Error(`دریافت ${url} ناموفق بود (${res.status})`);
  const saved = res.clone();
  const bytes = new Uint8Array(await res.arrayBuffer());
  await cache.put(url, saved);
  return bytes;
}

let renderReady = null;
/** رندر SVG به PNG با resvg-wasm (بسته‌بندی‌شده در Worker) و فونت وزیرمتن */
async function renderSvg(svg) {
  renderReady ??= (async () => {
    await initWasm(wasmModule);
    const fonts = await Promise.all(
      FONT_URLS.map((url) => cachedFontBytes(url).catch(() => null)),
    );
    const bufs = fonts.filter(Boolean);
    if (!bufs.length) throw new Error("فونت وزیرمتن دریافت نشد");
    return bufs;
  })();
  const fontBuffers = await renderReady;
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: 1080 },
    font: {
      fontBuffers,
      loadSystemFonts: false,
      defaultFontFamily: "Vazirmatn",
    },
  });
  return resvg.render().asPng();
}

async function baleCall(token, apiBase, method, body) {
  const response = await fetch(`${apiBase}${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  return {
    ok: response.ok,
    result: await response.json().catch(() => ({})),
  };
}

/** به یک آپدیت بله پاسخ می‌دهد (کارت شهر یا راهنما) */
async function handleUpdate(update, env) {
  const msg = update.message ?? update.edited_message;
  const chatId = msg?.chat?.id;
  const text = msg?.text;
  if (chatId == null || !text) return;
  const apiBase = env.BOT_API_BASE || "https://tapi.bale.ai/bot";
  const action = classifyText(text);
  if (action.kind === "ignore") return;
  const short = (e) => {
    if (e instanceof Error) return String(e.message || e).slice(0, 140);
    if (e instanceof ArrayBuffer) return `ArrayBuffer(${e.byteLength} بایت)`;
    if (ArrayBuffer.isView(e))
      return `${e.constructor?.name || "view"}(${e.byteLength})`;
    return String(e).slice(0, 140);
  };
  const reply = (text) =>
    baleCall(env.BOT_TOKEN, apiBase, "sendMessage", { chat_id: chatId, text });

  if (action.kind === "help") {
    await reply(HELP_TEXT);
    return;
  }

  const subKey = `sub:${chatId}`;
  if (action.kind === "unsubscribe") {
    if (!env.SUBS) {
      await reply("قابلیت اشتراک هنوز فعال نیست.");
      return;
    }
    const had = await env.SUBS.get(subKey);
    await env.SUBS.delete(subKey);
    await reply(
      had
        ? "اشتراکت لغو شد. ✅ هر وقت خواستی دوباره /subscribe بزن."
        : "فعلاً اشتراکی نداشتی. برای فعال‌کردن: /subscribe نام‌شهر",
    );
    return;
  }
  if (action.kind === "substatus") {
    if (!env.SUBS) {
      await reply("قابلیت اشتراک هنوز فعال نیست.");
      return;
    }
    const cur = await env.SUBS.get(subKey, "json");
    await reply(
      cur?.city
        ? `اشتراک فعال: شهر «${cur.city}» 📌 هر صبح کارتش را می‌فرستم.\nبرای لغو: /unsubscribe`
        : "فعلاً اشتراکی نداری.\nبرای فعال‌کردن: /subscribe نام‌شهر",
    );
    return;
  }
  if (action.kind === "subscribe") {
    if (!env.SUBS) {
      await reply("قابلیت اشتراک هنوز فعال نیست.");
      return;
    }
    try {
      const { data } = await fetchWeatherData(action.city);
      await env.SUBS.put(
        subKey,
        JSON.stringify({
          chatId,
          city: data.city,
          since: new Date().toISOString(),
        }),
      );
      await reply(
        `اشتراک شهر «${data.city}» فعال شد. ✅ هر صبح کارتش را برایت می‌فرستم.\nبرای لغو: /unsubscribe`,
      );
    } catch (error) {
      console.error("subscribe:", String(error));
      await reply(`ثبت اشتراک نشد: ${short(error)}`);
      return;
    }
    // کارت همین شهر هم برای کاربر فرستاده می‌شود
  }

  let data, caption, svg;
  try {
    ({ data, caption, svg } = await fetchWeatherData(action.city));
  } catch (error) {
    console.error("fetch:", String(error));
    if (short(error).includes("پیدا نشد")) {
      await reply(
        `نتوانستم «${action.city}» را پیدا کنم؛ نام شهر را دوباره بنویس. 🙏`,
      );
    } else {
      await reply(`دریافت اطلاعات «${action.city}» نشد: ${short(error)}`);
    }
    return;
  }
  let png;
  try {
    png = await renderSvg(svg);
  } catch (error) {
    console.error("render:", String(error));
    await reply(`ساخت تصویر کارت نشد: ${short(error)}`);
    return;
  }
  try {
    await sendCardToChat(env.BOT_TOKEN, apiBase, chatId, png, caption);
    console.log(`کارت ${data.city} برای چت ${chatId} ارسال شد.`);
  } catch (error) {
    console.error("send:", String(error));
    await reply(`ارسال کارت نشد: ${short(error)}`);
  }
}

function text(s) {
  return new Response(s, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const apiBase = env.BOT_API_BASE || "https://tapi.bale.ai/bot";

    if (request.method === "GET" && url.pathname === "/activate") {
      if (!env.BOT_TOKEN) {
        return text("ابتدا Secret بنام BOT_TOKEN را به Worker اضافه کنید.");
      }
      const res = await baleCall(env.BOT_TOKEN, apiBase, "setWebhook", {
        url: `${url.origin}/`,
        drop_pending_updates: true,
      });
      return text(
        res.ok
          ? "وب‌هوک فعال شد ✅ حالا در چت ربات نام شهر را بنویس."
          : `خطا در فعال‌سازی: ${JSON.stringify(res.result).slice(0, 300)}`,
      );
    }

    if (request.method === "GET" && url.pathname === "/deactivate") {
      const res = await baleCall(env.BOT_TOKEN, apiBase, "deleteWebhook", {});
      return text(res.ok ? "وب‌هوک برداشته شد." : "خطا در برداشتن وب‌هوک.");
    }

    if (request.method === "GET" && url.pathname === "/subscribers") {
      const provided = request.headers.get("x-bot-token") || "";
      if (!env.BOT_TOKEN || provided !== env.BOT_TOKEN) {
        return new Response("forbidden", { status: 403 });
      }
      if (!env.SUBS) {
        return new Response(
          JSON.stringify({ ok: true, enabled: false, subscribers: [] }),
          { headers: { "content-type": "application/json" } },
        );
      }
      const list = await env.SUBS.list({ prefix: "sub:" });
      const subscribers = [];
      for (const key of (list.keys ?? []).slice(0, 500)) {
        const value = await env.SUBS.get(key.name, "json");
        if (value?.chatId != null && value?.city) {
          subscribers.push({ chatId: value.chatId, city: value.city });
        }
      }
      return new Response(
        JSON.stringify({ ok: true, enabled: true, subscribers }),
        { headers: { "content-type": "application/json" } },
      );
    }

    if (request.method === "GET") return text("هواچه زنده است 🌤");

    if (request.method === "POST") {
      const update = await request.json().catch(() => null);
      if (update) {
        ctx.waitUntil(
          handleUpdate(update, env).catch((e) => console.error(String(e))),
        );
      }
      return new Response("ok");
    }

    return new Response("not found", { status: 404 });
  },
};
