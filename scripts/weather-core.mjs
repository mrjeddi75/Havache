/**
 * هسته‌ی مشترک ساخت کارت آب‌وهوا — بدون وابستگی به Node تا در Cloudflare Worker
 * هم قابل استفاده باشد (فقط Web API: fetch / FormData / Blob).
 * منطق این فایل تنها منبع حقیقت کارت است (نسخه‌ی Node و Worker هر دو از همین‌جا می‌خوانند).
 */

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

// نشان درجه در متن راست‌چین کنار عدد می‌پرد؛ ایزوله‌ی LTR نگهش می‌دارد (۷° نه °۷)
const LRI = "\u2066";
const PDI = "\u2069";

export function deg(value, digits = 0) {
  if (value === null || value === undefined || !Number.isFinite(Number(value)))
    return fa(value);
  return `${LRI}${fa(value, digits)}°${PDI}`;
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
  const tempText = deg(data.temp);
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
  ${chip(60, "بیشینه / کمینه", `${fa(data.tmax)} / ${fa(data.tmin)}`)}
  ${chip(300, "احتمال بارش", `${fa(data.rainProb)}٪`)}
  ${chip(540, "باد", `${fa(data.wind)} km/h`)}
  ${chip(780, "UV", fa(data.uv))}
  ${(data.evening ?? [])
    .map(
      (seg, i) => `
    <rect x="${46 + i * 250}" y="812" width="238" height="88" rx="20" fill="rgba(255,255,255,0.09)"/>
    <text x="${165 + i * 250}" y="848" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.72)" text-anchor="middle">${seg.label}</text>
    <text x="${165 + i * 250}" y="884" font-family="Vazirmatn" font-size="25" font-weight="600" fill="#ffffff" text-anchor="middle">${fa(seg.temp)} · بارش ${fa(seg.rain)}٪</text>`,
    )
    .join("")}
  <text x="540" y="936" font-family="Vazirmatn" font-size="26" fill="rgba(255,255,255,0.85)" text-anchor="middle">طلوع ${data.sunrise}  ·  غروب ${data.sunset}</text>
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
    `هم‌اکنون: ${deg(data.temp)} (${data.conditionLabel})`,
    `بیشینه/کمینه: ${deg(data.tmax)} / ${deg(data.tmin)} · احساس دما: ${deg(data.feelsLike)}`,
    `باد: ${fa(data.wind)} کیلومتر/ساعت · احتمال بارش: ${fa(data.rainProb)}٪ · UV: ${fa(data.uv)}`,
    `طلوع ${data.sunrise} · غروب ${data.sunset}`,
  ];
  if (data.evening?.length) {
    lines.push(
      "",
      `تا شب: ${data.evening.map((s) => `${s.label} تا ${deg(s.temp)} (بارش ${fa(s.rain)}٪)`).join(" · ")}`,
    );
  }
  if (data.tomorrow) {
    lines.push(
      "",
      `فردا: ${data.tomorrow.conditionLabel}، ${deg(data.tomorrow.tmax)}/${deg(data.tomorrow.tmin)}، احتمال بارش ${fa(data.tomorrow.rainProb)}٪`,
    );
  }
  lines.push("", `💡 ${data.tip}`);
  return lines.join("\n");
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

/** داده‌ی شهر را می‌گیرد و SVG کارت و کپشن را می‌سازد (بدون رندر PNG) */
/** جغرافیای شهر (نام رسمی + مختصات) */
export async function geocodePlace(city) {
  const geo = await fetchJson(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fa&format=json`,
  );
  const place = geo.results?.[0];
  if (!place) throw new Error(`شهر «${city}» پیدا نشد.`);
  return place;
}

export async function fetchWeatherData(city) {
  const place = await geocodePlace(city);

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
  return { data, svg: buildCardSvg(data), caption: buildCaption(data) };
}

/** داده‌ی روزانه‌ی خام چند روز برای پیش‌بینی/هشدار */
async function fetchDailyRaw(city, days) {
  const place = await geocodePlace(city);
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    timezone: "Asia/Tehran",
    forecast_days: String(Math.min(days, 16)),
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max",
    wind_speed_unit: "kmh",
  });
  const raw = await fetchJson(
    `https://api.open-meteo.com/v1/forecast?${params}`,
  );
  return { place, raw };
}

function dayMeta(iso) {
  const date = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  const opts = { timeZone: "Asia/Tehran" };
  return {
    weekday: date.toLocaleDateString("fa-IR", { ...opts, weekday: "long" }),
    dayMonth: date.toLocaleDateString("fa-IR", {
      ...opts,
      day: "numeric",
      month: "long",
    }),
  };
}

/** پیش‌بینی چند روز آینده (از فردا) برای کارت و کپشن */
export async function fetchForecastData(city, days = 7) {
  const { place, raw } = await fetchDailyRaw(city, days + 1);
  const list = [];
  const total = raw.daily?.time?.length ?? 0;
  for (let i = 1; i <= days && i < total; i++) {
    const pick = pickDaily(raw, i);
    const meta = dayMeta(raw.daily.time[i]);
    const info = weatherInfo(pick.code);
    list.push({
      title: i === 1 ? "فردا" : i === 2 ? "پس‌فردا" : meta.weekday,
      date: meta.dayMonth,
      ...pick,
      conditionLabel: info.label,
      kind: info.kind,
    });
  }
  return {
    city: place.name || city,
    region: [place.admin1, place.country].filter(Boolean).join("، "),
    dateLabel: formatDateLabel(new Date()),
    days: list,
  };
}

const SNOW_CODES = new Set([71, 73, 75, 77, 79, 85, 86]);

/** هشدارهای آب‌وهوا از روی داده‌ی روزانه (امروز/فردا) */
export function computeAlerts(days) {
  const out = [];
  for (const d of days ?? []) {
    const add = (level, title, detail) =>
      out.push({ level, title, detail, label: d.label ?? "" });
    const code = Number(d.code);
    const tmax = Number(d.tmax);
    const tmin = Number(d.tmin);
    const rain = Number(d.rainProb);
    const wind = Number(d.wind);
    const uv = Number(d.uv);
    if (Number.isFinite(code) && code >= 95) {
      add(
        "hazard",
        "طوفان و رعدوبرق",
        "از تردد غیرضروری و فضای باز پرهیز کنید",
      );
    } else if (SNOW_CODES.has(code)) {
      add("hazard", "بارش برف", "برف و لغزندگی جاده‌ها پیش‌بینی می‌شود");
    }
    if (Number.isFinite(tmax) && tmax >= 35)
      add("hazard", "گرمای شدید", `بیشینه‌ی دما تا ${deg(tmax)} می‌رسد`);
    if (Number.isFinite(tmin) && tmin <= -5) {
      add("hazard", "سرمای شدید", `کمینه‌ی دما تا ${deg(tmin)} پایین می‌آید`);
    } else if (Number.isFinite(tmin) && tmin <= 0) {
      add(
        "warning",
        "یخبندان شبانه",
        "دمای شب زیر صفر می‌رود؛ از گیاهان و لوله‌ها محافظت کنید",
      );
    }
    if (Number.isFinite(rain) && rain >= 70)
      add("warning", "احتمال بارش بالا", `احتمال بارش تا ${fa(rain)}٪`);
    if (Number.isFinite(wind) && wind >= 50)
      add("warning", "باد شدید", `سرعت باد تا ${fa(wind)} کیلومتر بر ساعت`);
    if (Number.isFinite(uv) && uv >= 8)
      add(
        "info",
        "آفتاب شدید",
        `شاوند UV تا ${fa(uv)}؛ ضدآفتاب و کلاه فراموش نشود`,
      );
  }
  const order = { hazard: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** داده‌ی هشدارهای امروز و فردا برای یک شهر */
export async function fetchCityAlerts(city) {
  const { place, raw } = await fetchDailyRaw(city, 2);
  const days = [];
  const total = raw.daily?.time?.length ?? 0;
  for (let i = 0; i < 2 && i < total; i++) {
    const pick = pickDaily(raw, i);
    const info = weatherInfo(pick.code);
    days.push({
      label: i === 0 ? "امروز" : "فردا",
      ...pick,
      conditionLabel: info.label,
    });
  }
  return {
    city: place.name || city,
    dateLabel: formatDateLabel(new Date()),
    days,
    alerts: computeAlerts(days),
  };
}

/** کارت پیش‌بینی چندروزه (۱۰۸۰×حدود ۱۲۵۰) با هویت بصری هواچه */
export function buildForecastCardSvg(fc) {
  const rows = (fc.days ?? [])
    .map((d, i) => {
      const y = 388 + i * 116;
      const bg =
        i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.07)";
      return `
  <rect x="60" y="${y}" width="960" height="100" rx="22" fill="${bg}"/>
  <text x="880" y="${y + 44}" font-family="Vazirmatn" font-size="28" font-weight="700" fill="#ffffff" text-anchor="middle">${d.title}</text>
  <text x="880" y="${y + 78}" font-family="Vazirmatn" font-size="21" fill="rgba(255,255,255,0.65)" text-anchor="middle">${d.date}</text>
  ${iconSvg(d.kind, 660, y + 50, 0.42)}
  <text x="430" y="${y + 62}" font-family="Vazirmatn" font-size="26" fill="rgba(255,255,255,0.85)" text-anchor="middle">${fa(d.rainProb)}٪</text>
  <text x="185" y="${y + 62}" font-family="Vazirmatn" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">${fa(d.tmax)} / ${fa(d.tmin)}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${388 + (fc.days?.length ?? 0) * 116 + 128}" viewBox="0 0 1080 ${388 + (fc.days?.length ?? 0) * 116 + 128}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0C2E5F"/><stop offset="0.55" stop-color="#1B62C4"/><stop offset="1" stop-color="#2E86E8"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="${388 + (fc.days?.length ?? 0) * 116 + 128}" fill="url(#bg)"/>
  <circle cx="120" cy="980" r="260" fill="rgba(255,255,255,0.05)"/>
  <circle cx="980" cy="120" r="200" fill="rgba(255,255,255,0.06)"/>
  <rect x="438" y="40" width="88" height="88" rx="22" fill="#ffffff"/>
  <g transform="translate(448,50) scale(1.45)">
    <path d="M8 4a20 20 0 0 1 20 20c0 6-3 9-8 12l2 8-9-5c-9-1-15-7-15-15A20 20 0 0 1 8 4z" fill="#1E6FD9"/>
    <circle cx="17" cy="17" r="6" fill="#F5A623"/>
    <path d="M15 27a7 7 0 0 1 1-13.9A9 9 0 0 1 33.5 16H34a6 6 0 0 1 0 12H15z" fill="#ffffff"/>
  </g>
  <text x="640" y="102" font-family="Vazirmatn" font-size="46" font-weight="800" fill="#ffffff" text-anchor="middle">هواچه</text>
  <text x="540" y="152" font-family="Vazirmatn" font-size="24" fill="rgba(255,255,255,0.8)" text-anchor="middle">پیش‌بینی چندروزه‌ی آب‌وهوا</text>
  <rect x="330" y="186" width="420" height="58" rx="29" fill="rgba(255,255,255,0.14)"/>
  <text x="540" y="225" font-family="Vazirmatn" font-size="28" fill="#ffffff" text-anchor="middle">${fc.dateLabel}</text>
  <text x="540" y="308" font-family="Vazirmatn" font-size="64" font-weight="800" fill="#ffffff" text-anchor="middle">${fc.city}</text>
  <text x="880" y="362" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.6)" text-anchor="middle">روز</text>
  <text x="430" y="362" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.6)" text-anchor="middle">احتمال بارش</text>
  <text x="185" y="362" font-family="Vazirmatn" font-size="22" fill="rgba(255,255,255,0.6)" text-anchor="middle">بیشینه / کمینه (سانتی‌گراد)</text>
  ${rows}
  <text x="540" y="${388 + (fc.days?.length ?? 0) * 116 + 78}" font-family="Vazirmatn" font-size="24" fill="rgba(255,255,255,0.65)" text-anchor="middle">mrjeddi75.github.io/Havache</text>
</svg>`;
}

/** کپشن متنی پیش‌بینی چندروزه */
export function buildForecastCaption(fc) {
  const lines = [
    `🌤 پیش‌بینی چندروزه هواچه`,
    `📍 ${fc.city} — ${fc.dateLabel}`,
    ``,
  ];
  for (const d of fc.days ?? []) {
    lines.push(
      `${d.title} (${d.date}): ${d.conditionLabel}، ${deg(d.tmax)}/${deg(d.tmin)}، بارش ${fa(d.rainProb)}٪`,
    );
  }
  const winds = (fc.days ?? []).map((d) => Number(d.wind) || 0);
  if (winds.length) {
    lines.push(
      ``,
      `💨 بیشینه‌ی باد در این مدت: ${fa(Math.max(...winds))} کیلومتر/ساعت`,
    );
  }
  return lines.join("\n");
}

const ALERT_COLORS = { hazard: "#FF6B6B", warning: "#FFC857", info: "#8ED6FF" };

/** کارت هشدار آب‌وهوا */
export function buildAlertCardSvg({ city, dateLabel, alerts }) {
  const rowH = 128;
  const h = 372 + (alerts?.length ?? 0) * rowH + 96;
  const rows = (alerts ?? [])
    .map((a, i) => {
      const y = 356 + i * rowH;
      const color = ALERT_COLORS[a.level] ?? ALERT_COLORS.info;
      return `
  <rect x="60" y="${y}" width="960" height="112" rx="22" fill="rgba(255,255,255,0.10)"/>
  <rect x="944" y="${y + 18}" width="58" height="76" rx="16" fill="${color}"/>
  <text x="836" y="${y + 50}" font-family="Vazirmatn" font-size="29" font-weight="700" fill="#ffffff" text-anchor="middle">${a.title}</text>
  <text x="836" y="${y + 86}" font-family="Vazirmatn" font-size="21" fill="rgba(255,255,255,0.65)" text-anchor="middle">${a.label}</text>
  <text x="475" y="${y + 68}" font-family="Vazirmatn" font-size="24" fill="rgba(255,255,255,0.85)" text-anchor="middle">${a.detail}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${h}" viewBox="0 0 1080 ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0C2E5F"/><stop offset="0.55" stop-color="#1B62C4"/><stop offset="1" stop-color="#2E86E8"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="${h}" fill="url(#bg)"/>
  <circle cx="980" cy="120" r="200" fill="rgba(255,255,255,0.06)"/>
  <rect x="438" y="40" width="88" height="88" rx="22" fill="#ffffff"/>
  <g transform="translate(448,50) scale(1.45)">
    <path d="M8 4a20 20 0 0 1 20 20c0 6-3 9-8 12l2 8-9-5c-9-1-15-7-15-15A20 20 0 0 1 8 4z" fill="#1E6FD9"/>
    <circle cx="17" cy="17" r="6" fill="#F5A623"/>
    <path d="M15 27a7 7 0 0 1 1-13.9A9 9 0 0 1 33.5 16H34a6 6 0 0 1 0 12H15z" fill="#ffffff"/>
  </g>
  <text x="640" y="102" font-family="Vazirmatn" font-size="46" font-weight="800" fill="#ffffff" text-anchor="middle">هواچه</text>
  <text x="540" y="152" font-family="Vazirmatn" font-size="24" fill="rgba(255,255,255,0.8)" text-anchor="middle">هشدار آب‌وهوا</text>
  <rect x="330" y="186" width="420" height="58" rx="29" fill="rgba(255,255,255,0.14)"/>
  <text x="540" y="225" font-family="Vazirmatn" font-size="28" fill="#ffffff" text-anchor="middle">${dateLabel}</text>
  <text x="540" y="306" font-family="Vazirmatn" font-size="52" font-weight="800" fill="#ffffff" text-anchor="middle">${city}</text>
  ${rows}
  <text x="540" y="${h - 44}" font-family="Vazirmatn" font-size="23" fill="rgba(255,255,255,0.6)" text-anchor="middle">mrjeddi75.github.io/Havache</text>
</svg>`;
}

/** کپشن متنی هشدارها */
export function buildAlertCaption({ city, dateLabel, alerts }) {
  const icon = { hazard: "🔴", warning: "🟠", info: "🔵" };
  const lines = [`⚠️ هشدار آب‌وهوا`, `📍 ${city} — ${dateLabel}`, ``];
  for (const a of alerts ?? []) {
    lines.push(`${icon[a.level] ?? "🔵"} ${a.label}: ${a.title} — ${a.detail}`);
  }
  lines.push("", `💡 پیش از بیرون رفتن، وضعیت را دوباره بررسی کنید.`);
  return lines.join("\n");
}

export const HELP_TEXT = `سلام! من هواچه‌ام 🌤
نام هر شهری را بنویس تا کارت آب‌و هوایش را همین‌جا برایت بفرستم.

مثال: تبریز

📌 اشتراک روزانه:
/subscribe تبریز — هر صبح کارت همان شهر را برایت بفرستم
/unsubscribe — لغو اشتراک
/status — وضعیت اشتراک

می‌توانی چند شهر پشت سر هم بپرسی.`;

/** نوع پیام کاربر را مشخص می‌کند */
export function classifyText(text) {
  const t = String(text ?? "").trim();
  if (!t) return { kind: "ignore" };
  if (t.startsWith("/")) {
    const m = t.match(/^\/(\S+)\s*([\s\S]*)$/);
    const cmd = (m?.[1] ?? "").toLowerCase();
    const rest = (m?.[2] ?? "").trim();
    if (cmd === "sub" || cmd === "subscribe") {
      return rest ? { kind: "subscribe", city: rest } : { kind: "substatus" };
    }
    if (
      cmd === "unsub" ||
      cmd === "unsubscribe" ||
      cmd === "stop" ||
      cmd === "leave"
    ) {
      return { kind: "unsubscribe" };
    }
    if (cmd === "status") return { kind: "substatus" };
    return { kind: "help" };
  }
  if (t === "لغو اشتراک" || t === "لغو") return { kind: "unsubscribe" };
  if (t === "اشتراک من" || t === "اشتراک") return { kind: "substatus" };
  if (t.startsWith("اشتراک ")) {
    const city = t.slice("اشتراک ".length).trim();
    return city ? { kind: "subscribe", city } : { kind: "substatus" };
  }
  if (t.length > 60) return { kind: "help" };
  return { kind: "city", city: t };
}
