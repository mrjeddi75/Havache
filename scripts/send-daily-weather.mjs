#!/usr/bin/env node
/**
 * ارسال روزانه‌ی کارت آب‌وهوای یک شهر به کانال بله (یا هر بات سازگار با Telegram).
 * داده از Open-Meteo (geocoding + forecast) و کارت گرافیکی PNG با فونت وزیرمتن.
 *
 * متغیرهای محیطی:
 *   BOT_TOKEN      — کلید بات (از GitHub Secrets؛ هرگز در کد یا گفت‌وگو وارد نشود)
 *   CHAT_ID        — شناسه‌ی کانال مثل @channelusername
 *   WEATHER_CITY   — نام شهر (پیش‌فرض: تهران)
 *   BOT_API_BASE   — نشانی پایه‌ی API بات (پیش‌فرض بله؛ برای تلگرام: https://api.telegram.org/bot)
 *   DRY_RUN=1      — ساخت کارت بدون ارسال (برای آزمایش محلی)
 */
import { readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");

/** ارقام فارسی — هماهنگ با faDigits.ts صفحه‌ی اصلی */
export function toFaDigits(value) {
  return String(value)
    .replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)])
    .replace(/(?<=[۰-۹])\.(?=[۰-۹])/g, "٫");
}

export function fa(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value)))
    return "—";
  return toFaDigits(Number(value).toFixed(digits));
}

const WEATHER = [
  { max: 0, label: "صاف", kind: "sunny" },
  { max: 2, label: "کمی ابری", kind: "sunny" },
  { max: 3, label: "ابری", kind: "cloudy" },
  { max: 48, label: "مه‌آلود", kind: "fog" },
  { max: 57, label: "نم‌باران", kind: "rain" },
  { max: 67, label: "بارانی", kind: "rain" },
  { max: 77, label: "برفی", kind: "snow" },
  { max: 82, label: "رگبار", kind: "rain" },
  { max: 86, label: "برفبار", kind: "snow" },
  { max: 99, label: "طوفانی", kind: "storm" },
];

export function weatherInfo(code) {
  if (code === null || code === undefined || code === "")
    return { label: "نامشخص", kind: "cloudy" };
  const n = Number(code);
  if (!Number.isFinite(n)) return { label: "نامشخص", kind: "cloudy" };
  for (const entry of WEATHER)
    if (n <= entry.max) return { label: entry.label, kind: entry.kind };
  return { label: "طوفانی", kind: "storm" };
}

/** یک جمله‌ی کوتاه راهنما مثل conditionTip صفحه‌ی اصلی */
export function tipFor(data) {
  if ((data.rainProb ?? 0) >= 60)
    return "امروز بارندگی پیش‌بینی می‌شود؛ چترت را فراموش نکن.";
  if ((data.tmax ?? 0) >= 35)
    return "هوای بسیار گرمی در راه است؛ آب کافی بنوش و از آفتاب دوری کن.";
  if ((data.uv ?? 0) >= 8) return "آفتاب امروز شدید است؛ ضدآفتاب یادت نرود.";
  if ((data.tmin ?? 5) <= 0) return "دمای هوا زیر صفر می‌رود؛ گرم بپوش.";
  if ((data.wind ?? 0) >= 40) return "باد شدیدی می‌وزد؛ مراقب اشیای سبک باش.";
  return "روز خوبی داشته باشی.";
}

function iconSvg(kind, cx, cy, scale) {
  const s = (inner) =>
    `<g transform="translate(${cx},${cy}) scale(${scale})">${inner}</g>`;
  const cloud = `<path d="M-52 22a30 30 0 0 1 4-59 42 42 0 0 1 80 9 27 27 0 0 1-4 50z" fill="rgba(255,255,255,0.92)"/>`;
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * 45 * Math.PI) / 180;
    const x1 = Math.sin(a) * 62,
      y1 = -Math.cos(a) * 62;
    const x2 = Math.sin(a) * 88,
      y2 = -Math.cos(a) * 88;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#FFC857" stroke-width="12" stroke-linecap="round"/>`;
  }).join("");
  if (kind === "sunny")
    return s(`${rays}<circle cx="0" cy="0" r="46" fill="#FFC857"/>`);
  if (kind === "cloudy")
    return s(`${cloud}<circle cx="-38" cy="-34" r="22" fill="#FFD98A"/>`);
  if (kind === "rain")
    return s(
      `${cloud}<line x1="-30" y1="42" x2="-40" y2="72" stroke="#8ED6FF" stroke-width="11" stroke-linecap="round"/><line x1="0" y1="42" x2="-10" y2="72" stroke="#8ED6FF" stroke-width="11" stroke-linecap="round"/><line x1="30" y1="42" x2="20" y2="72" stroke="#8ED6FF" stroke-width="11" stroke-linecap="round"/>`,
    );
  if (kind === "snow")
    return s(
      `${cloud}<circle cx="-30" cy="55" r="7" fill="#EAF4FF"/><circle cx="2" cy="66" r="7" fill="#EAF4FF"/><circle cx="32" cy="52" r="7" fill="#EAF4FF"/>`,
    );
  if (kind === "storm")
    return s(
      `${cloud}<path d="M8 34 L-18 78 L2 78 L-8 112 L26 64 L6 64 Z" fill="#FFD166"/>`,
    );
  return s(
    `<line x1="-46" y1="-8" x2="46" y2="-8" stroke="rgba(255,255,255,0.9)" stroke-width="13" stroke-linecap="round"/><line x1="-34" y1="18" x2="34" y2="18" stroke="rgba(255,255,255,0.75)" stroke-width="13" stroke-linecap="round"/><line x1="-44" y1="44" x2="44" y2="44" stroke="rgba(255,255,255,0.6)" stroke-width="13" stroke-linecap="round"/>`,
  );
}

/** کارت مربعی ۱۰۸۰×۱۰۸۰ با هویت بصری هواچه */
export function buildCardSvg(data) {
  const chip = (x, label, value, w = 220) => `
    <rect x="${x}" y="704" width="${w}" height="100" rx="22" fill="rgba(255,255,255,0.12)"/>
    <text x="${x + w / 2}" y="742" font-family="Vazirmatn" font-size="23" fill="rgba(255,255,255,0.75)" text-anchor="middle">${label}</text>
    <text x="${x + w / 2}" y="784" font-family="Vazirmatn" font-size="31" font-weight="600" fill="#ffffff" text-anchor="middle">${value}</text>`;
  const tempText = `${fa(data.temp, data.temp !== null && Math.abs(data.temp) < 10 && data.temp % 1 !== 0 ? 1 : 0)}°`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0C2E5F"/><stop offset="0.55" stop-color="#1B62C4"/><stop offset="1" stop-color="#2E86E8"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="1080" fill="url(#bg)"/>
  <circle cx="120" cy="980" r="260" fill="rgba(255,255,255,0.05)"/>
  <circle cx="980" cy="120" r="200" fill="rgba(255,255,255,0.06)"/>
  <rect x="438" y="40" width="88" height="88" rx="22" fill="#ffffff"/>
  <g transform="translate(448,50) scale(1.45)">
    <path d="M8 4a20 20 0 0 1 20 20c0 6-3 9-8 12l2 8-9-5c-9-1-15-7-15-15A20 20 0 0 1 8 4z" fill="#1E6FD9"/>
    <circle cx="17" cy="17" r="6" fill="#F5A623"/>
    <path d="M15 27a7 7 0 0 1 1-13.9A9 9 0 0 1 33.5 16H34a6 6 0 0 1 0 12H15z" fill="#ffffff"/>
  </g>
  <text x="640" y="102" font-family="Vazirmatn" font-size="46" font-weight="800" fill="#ffffff" text-anchor="middle">هواچه</text>
  <text x="540" y="152" font-family="Vazirmatn" font-size="24" fill="rgba(255,255,255,0.8)" text-anchor="middle">گزارش صبحگاهی آب‌وهوا</text>
  <rect x="330" y="186" width="420" height="58" rx="29" fill="rgba(255,255,255,0.14)"/>
  <text x="540" y="225" font-family="Vazirmatn" font-size="28" fill="#ffffff" text-anchor="middle">${data.dateLabel}</text>
  <text x="540" y="316" font-family="Vazirmatn" font-size="76" font-weight="800" fill="#ffffff" text-anchor="middle">${data.city}</text>
  <text x="540" y="370" font-family="Vazirmatn" font-size="27" fill="rgba(255,255,255,0.72)" text-anchor="middle">${data.region}</text>
  ${iconSvg(data.kind, 540, 452, 1.0)}
  <text x="540" y="642" font-family="Vazirmatn" font-size="112" font-weight="800" fill="#ffffff" text-anchor="middle">${tempText}</text>
  <text x="540" y="688" font-family="Vazirmatn" font-size="34" fill="rgba(255,255,255,0.88)" text-anchor="middle">${data.conditionLabel}</text>
  ${chip(60, "بیشینه / کمینه", `${fa(data.tmax)}° / ${fa(data.tmin)}°`)}
  ${chip(300, "احتمال بارش", `${fa(data.rainProb)}٪`)}
  ${chip(540, "باد", `${fa(data.wind)} km/h`)}
  ${chip(780, "UV", fa(data.uv))}
  ${(data.evening ?? [])
    .map(
      (seg, i) => `
    <rect x="${46 + i * 250}" y="812" width="238" height="88" rx="20" fill="rgba(255,255,255,0.09)"/>
    <text x="${165 + i * 250}" y="848" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.72)" text-anchor="middle">${seg.label}</text>
    <text x="${165 + i * 250}" y="884" font-family="Vazirmatn" font-size="25" font-weight="600" fill="#ffffff" text-anchor="middle">${fa(seg.temp)}° · بارش ${fa(seg.rain)}٪</text>`,
    )
    .join("")}
  <text x="540" y="936" font-family="Vazirmatn" font-size="26" fill="rgba(255,255,255,0.85)" text-anchor="middle">طلوع ${data.sunrise}  ·  غروب ${data.sunset}  ·  احساس دما ${fa(data.feelsLike)}°</text>
  <text x="540" y="976" font-family="Vazirmatn" font-size="25" fill="rgba(255,255,255,0.8)" text-anchor="middle">${data.tip}</text>
  <text x="540" y="1036" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.55)" text-anchor="middle">mrjeddi75.github.io/Havache</text>
</svg>`;
}

/** متن همراه کارت (متن ساده‌ی بدون تگ — سازگار با بله) */
export function buildCaption(data) {
  const lines = [
    `🌤 گزارش صبحگاهی هواچه`,
    `📍 ${data.city} — ${data.dateLabel}`,
    ``,
    `هم‌اکنون: ${fa(data.temp)}° (${data.conditionLabel})`,
    `بیشینه/کمینه: ${fa(data.tmax)}° / ${fa(data.tmin)}° · احساس دما: ${fa(data.feelsLike)}°`,
    `باد: ${fa(data.wind)} کیلومتر/ساعت · احتمال بارش: ${fa(data.rainProb)}٪ · UV: ${fa(data.uv)}`,
    `طلوع ${data.sunrise} · غروب ${data.sunset}`,
  ];
  if (data.evening?.length) {
    lines.push(
      "",
      `تا شب: ${data.evening.map((s) => `${s.label} تا ${fa(s.temp)}° (بارش ${fa(s.rain)}٪)`).join(" · ")}`,
    );
  }
  if (data.tomorrow) {
    lines.push(
      "",
      `فردا: ${data.tomorrow.conditionLabel}، ${fa(data.tomorrow.tmax)}°/${fa(data.tomorrow.tmin)}°، احتمال بارش ${fa(data.tomorrow.rainProb)}٪`,
    );
  }
  lines.push("", `💡 ${data.tip}`);
  return lines.join("\n");
}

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

function renderPng(svg) {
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

async function fetchJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok)
    throw new Error(
      `دریافت اطلاعات با خطا روبه‌رو شد (${response.status}): ${url}`,
    );
  return response.json();
}

export function pickDaily(raw, index) {
  const daily = raw.daily ?? {};
  return {
    tmax: daily.temperature_2m_max?.[index] ?? null,
    tmin: daily.temperature_2m_min?.[index] ?? null,
    rainProb: daily.precipitation_probability_max?.[index] ?? null,
    wind: daily.wind_speed_10m_max?.[index] ?? null,
    uv: daily.uv_index_max?.[index] ?? null,
    sunrise: String(daily.sunrise?.[index] ?? "").slice(11, 16),
    sunset: String(daily.sunset?.[index] ?? "").slice(11, 16),
    code: daily.weather_code?.[index] ?? null,
  };
}

/** برچسب تاریخ فارسی با چیدمان قطعی: «یکشنبه ۱۴ آذر ۱۴۰۵» */
export function formatDateLabel(date = new Date()) {
  const opts = { timeZone: "Asia/Tehran" };
  const weekday = date.toLocaleDateString("fa-IR", {
    ...opts,
    weekday: "long",
  });
  const day = date.toLocaleDateString("fa-IR", { ...opts, day: "numeric" });
  const month = date.toLocaleDateString("fa-IR", { ...opts, month: "long" });
  const year = date.toLocaleDateString("fa-IR", { ...opts, year: "numeric" });
  return `${weekday} ${day} ${month} ${year}`;
}

const DAY_WINDOWS = [
  { label: "صبح", from: 6, to: 12 },
  { label: "بعدازظهر", from: 12, to: 18 },
  { label: "عصر", from: 18, to: 21 },
  { label: "شب", from: 21, to: 24 },
];

/**
 * چشم‌انداز «تا شب» از روی داده‌ی ساعتی: بازه‌های باقی‌مانده‌ی امروز
 * + بیشینه/کمینه و بیشینه‌ی بارش/بادِ ساعات باقی‌مانده (دقیق‌تر از مقدار روزانه).
 */
export function pickRestOfDay(raw, nowHour, todayStr) {
  const h = raw?.hourly;
  if (!h?.time?.length || !h.temperature_2m?.length) return null;
  const remaining = [];
  for (let i = 0; i < h.time.length; i++) {
    const t = String(h.time[i]);
    if (!t.startsWith(todayStr)) continue;
    const hour = Number(t.slice(11, 13));
    if (hour < nowHour) continue;
    remaining.push(i);
  }
  if (!remaining.length) return null;
  const temps = h.temperature_2m;
  const rains = h.precipitation_probability ?? [];
  const winds = h.wind_speed_10m ?? [];
  const segments = DAY_WINDOWS.map((w) => {
    const idxs = remaining.filter((i) => {
      const hour = Number(String(h.time[i]).slice(11, 13));
      return hour >= w.from && hour < w.to;
    });
    if (!idxs.length) return null;
    return {
      label: w.label,
      temp: Math.round(Math.max(...idxs.map((i) => temps[i]))),
      rain: Math.round(Math.max(...idxs.map((i) => rains[i] ?? 0))),
    };
  }).filter(Boolean);
  return {
    tmax: Math.round(Math.max(...remaining.map((i) => temps[i]))),
    tmin: Math.round(Math.min(...remaining.map((i) => temps[i]))),
    rainProb: Math.round(Math.max(...remaining.map((i) => rains[i] ?? 0))),
    wind: Math.round(Math.max(...remaining.map((i) => winds[i] ?? 0))),
    segments,
  };
}

export function assembleData(
  city,
  region,
  dateLabel,
  current,
  today,
  tomorrow,
  rest = null,
) {
  const info = weatherInfo(current.code ?? today.code);
  const data = {
    city,
    region,
    dateLabel,
    temp: current.temp,
    feelsLike: current.feelsLike,
    conditionLabel: info.label,
    kind: info.kind,
    tmax: rest?.tmax ?? today.tmax,
    tmin: rest?.tmin ?? today.tmin,
    rainProb: rest?.rainProb ?? today.rainProb,
    wind: rest?.wind ?? today.wind,
    uv: today.uv,
    sunrise: toFaDigits(today.sunrise || "—"),
    sunset: toFaDigits(today.sunset || "—"),
  };
  data.tip = tipFor(data);
  if (rest?.segments?.length) data.evening = rest.segments;
  if (tomorrow) {
    const tInfo = weatherInfo(tomorrow.code);
    data.tomorrow = { ...tomorrow, conditionLabel: tInfo.label };
  }
  return data;
}

export async function buildWeatherCard(city) {
  const geo = await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fa&format=json`,
  );
  const place = geo.results?.[0];
  if (!place) throw new Error(`شهر «${city}» پیدا نشد.`);

  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    timezone: "Asia/Tehran",
    forecast_days: "2",
    current: "temperature_2m,apparent_temperature,weather_code",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max,sunrise,sunset",
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m",
    wind_speed_unit: "kmh",
  });
  const forecast = await fetchJson(
    `https://api.open-meteo.com/v1/forecast?${params}`,
  );
  const today = pickDaily(forecast, 0);
  const tomorrow = pickDaily(forecast, 1);
  const current = {
    temp: forecast.current?.temperature_2m ?? today.tmax,
    feelsLike: forecast.current?.apparent_temperature ?? null,
    code: forecast.current?.weather_code ?? today.code,
  };
  const now = new Date();
  const dateLabel = formatDateLabel(now);
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
  }).format(now);
  const nowHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tehran",
      hour: "2-digit",
      hour12: false,
    }).format(now),
  );
  const rest = pickRestOfDay(forecast, nowHour, todayStr);
  const regionParts = [place.admin1, place.country].filter(Boolean).join("، ");
  const data = assembleData(
    place.name || city,
    regionParts,
    dateLabel,
    current,
    today,
    tomorrow,
    rest,
  );
  const png = await renderPng(buildCardSvg(data));
  const caption = buildCaption(data);
  return { data, png, caption };
}

/** کارت را به یک چت می‌فرستد (عکس، با fallback به پیام متنی) */
export async function sendCardToChat(token, apiBase, chatId, png, caption) {
  const form = new FormData();
  form.set("chat_id", chatId);
  form.set("caption", caption);
  form.set(
    "photo",
    new Blob([png], { type: "image/png" }),
    "havache-weather.png",
  );
  const response = await fetch(`${apiBase}${token}/sendPhoto`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) {
    // اگر ارسال تصویر شکست خورد، حداقل پیام متنی برود
    const fallback = await fetch(`${apiBase}${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: caption,
      }),
      signal: AbortSignal.timeout(25000),
    });
    const fallbackResult = await fallback.json().catch(() => ({}));
    if (!fallback.ok || fallbackResult.ok === false) {
      throw new Error(
        `ارسال به کانال ناموفق بود: ${JSON.stringify(result).slice(0, 300)}`,
      );
    }
    console.log("کارت تصویری ارسال نشد؛ پیام متنی جایگزین ارسال شد.");
    return "text";
  }
  return "photo";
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
