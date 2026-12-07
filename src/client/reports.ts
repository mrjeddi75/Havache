import { CITIES } from "../shared/cities.js";
import { toFaDigits } from "./faDigits.js";
import { todayInZone } from "./time.js";
import { heatColor } from "./heatColor.js";
import { windDirectionLabel, type Category } from "./weatherCodes.js";
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  cumulativeRain,
  extremeDay,
  monthly,
  summarizeYear,
  windRoseBins,
  HEAT_THRESHOLD,
  type DayRecord,
  type MonthStat,
  type Span,
  type YearSummary,
} from "./reportStats.js";

type DailyColumn = (number | null)[] | undefined;
type DailyData = {
  time: string[];
  temperature_2m_mean: (number | null)[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
  snowfall_sum: (number | null)[];
  weathercode: (number | null)[];
  wind_speed_10m_max: (number | null)[];
  windgusts_10m_max: (number | null)[];
  winddirection_10m_dominant: (number | null)[];
  apparent_temperature_max: (number | null)[];
  apparent_temperature_min: (number | null)[];
  sunshine_duration: (number | null)[];
  daylight_duration: (number | null)[];
};
type RawDaily = {
  time: string[];
  temperature_2m_mean?: DailyColumn;
  temperature_2m_max?: DailyColumn;
  temperature_2m_min?: DailyColumn;
  precipitation_sum?: DailyColumn;
  snowfall_sum?: DailyColumn;
  weathercode?: DailyColumn;
  weather_code?: DailyColumn;
  wind_speed_10m_max?: DailyColumn;
  windgusts_10m_max?: DailyColumn;
  wind_gusts_10m_max?: DailyColumn;
  winddirection_10m_dominant?: DailyColumn;
  wind_direction_10m_dominant?: DailyColumn;
  apparent_temperature_max?: DailyColumn;
  apparent_temperature_min?: DailyColumn;
  sunshine_duration?: DailyColumn;
  daylight_duration?: DailyColumn;
};
type ArchiveResponse = { daily?: RawDaily; error?: boolean; reason?: string };
type CachedRecent = { city: string; start: string; end: string; fetchedAt: number; daily: DailyData };

const CACHE_KEY = "havache:reports:recent:v3";
const API = "https://archive-api.open-meteo.com/v1/archive";
const MONTHS = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const citySelect = $("city-select") as HTMLSelectElement;
const yearSelect = $("year-select") as HTMLSelectElement;
const form = $("report-form") as HTMLFormElement;
const status = $("report-status");
const results = $("report-results");
const themeButton = $("theme-toggle") as HTMLButtonElement;
const formatter = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", timeZone: "UTC" });
const dayFormatter = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", timeZone: "UTC" });
const numberFormat = new Intl.NumberFormat("fa-IR", { useGrouping: false });

function persianYear(date: Date): number {
  return Number(formatter.formatToParts(date).find((p) => p.type === "year")?.value);
}
function iso(date: Date): string { return date.toISOString().slice(0, 10); }
function yearStart(year: number): string {
  let low = Date.UTC(year + 621, 0, 1);
  let high = Date.UTC(year + 623, 0, 1);
  while (low < high) {
    const mid = Math.floor((low + high) / 2 / 86400000) * 86400000;
    if (persianYear(new Date(mid)) >= year) high = mid;
    else low = mid + 86400000;
  }
  return iso(new Date(low));
}
function yearRange(year: number): { start: string; end: string } {
  const start = yearStart(year);
  const end = new Date(Date.parse(yearStart(year + 1) + "T00:00:00Z") - 86400000);
  return { start: start < "1940-01-01" ? "1940-01-01" : start, end: iso(end) };
}
function todayIso(): string { return todayInZone("Asia/Tehran"); }
function subtractYears(date: string, years: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return iso(d);
}
function fmtDay(date: string | null): string {
  return date ? dayFormatter.format(new Date(date + "T12:00:00Z")) : "—";
}
/** ارقام فارسی با جداکننده‌ی اعشار فارسی — هماهنگ با بقیه‌ی رابط */
function fmt(value: number | null, digits = 1): string { return value === null ? "—" : toFaDigits(value.toFixed(digits)); }
function readCache(): CachedRecent | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw) as CachedRecent;
    if (!cache || !cache.city || !cache.daily?.time || !cache.start || !cache.end) return null;
    return cache;
  } catch { return null; }
}
function writeCache(value: CachedRecent): void {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(value)); } catch { /* cache is optional */ }
}
function normalizeDaily(raw: RawDaily): DailyData {
  const size = raw.time.length;
  const col = (values: DailyColumn): (number | null)[] =>
    Array.from({ length: size }, (_, i) => values?.[i] ?? null);
  return {
    time: raw.time.slice(),
    temperature_2m_mean: col(raw.temperature_2m_mean),
    temperature_2m_max: col(raw.temperature_2m_max),
    temperature_2m_min: col(raw.temperature_2m_min),
    precipitation_sum: col(raw.precipitation_sum),
    snowfall_sum: col(raw.snowfall_sum),
    weathercode: col(raw.weather_code ?? raw.weathercode),
    wind_speed_10m_max: col(raw.wind_speed_10m_max),
    windgusts_10m_max: col(raw.wind_gusts_10m_max ?? raw.windgusts_10m_max),
    winddirection_10m_dominant: col(raw.wind_direction_10m_dominant ?? raw.winddirection_10m_dominant),
    apparent_temperature_max: col(raw.apparent_temperature_max),
    apparent_temperature_min: col(raw.apparent_temperature_min),
    sunshine_duration: col(raw.sunshine_duration),
    daylight_duration: col(raw.daylight_duration),
  };
}
async function fetchDaily(cityName: string, start: string, end: string): Promise<DailyData> {
  const city = CITIES.find((item) => item.name === cityName);
  if (!city) throw new Error("لطفاً یک شهر معتبر انتخاب کنید.");
  const url = new URL(API);
  url.searchParams.set("latitude", String(city.lat));
  url.searchParams.set("longitude", String(city.lon));
  url.searchParams.set("start_date", start);
  url.searchParams.set("end_date", end);
  url.searchParams.set(
    "daily",
    [
      "temperature_2m_mean",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_sum",
      "snowfall_sum",
      "weather_code",
      "wind_speed_10m_max",
      "wind_gusts_10m_max",
      "wind_direction_10m_dominant",
      "apparent_temperature_max",
      "apparent_temperature_min",
      "sunshine_duration",
      "daylight_duration",
    ].join(",")
  );
  url.searchParams.set("timezone", "Asia/Tehran");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("precipitation_unit", "mm");
  url.searchParams.set("wind_speed_unit", "kmh");
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("دریافت اطلاعات با خطا روبه‌رو شد. کمی بعد دوباره تلاش کنید.");
  const data = await response.json() as ArchiveResponse;
  if (data.error || !data.daily?.time?.length) throw new Error(data.reason || "برای این بازه اطلاعاتی پیدا نشد.");
  return normalizeDaily(data.daily);
}
function mergeAndFilter(daily: DailyData, start: string, end: string): DailyData {
  const indices = daily.time.map((d, i) => ({ d, i })).filter(({ d }) => d >= start && d <= end);
  const pick = (values: (number | null)[] | undefined) => indices.map(({ i }) => values?.[i] ?? null);
  return {
    time: indices.map(({ d }) => d),
    temperature_2m_mean: pick(daily.temperature_2m_mean),
    temperature_2m_max: pick(daily.temperature_2m_max),
    temperature_2m_min: pick(daily.temperature_2m_min),
    precipitation_sum: pick(daily.precipitation_sum),
    snowfall_sum: pick(daily.snowfall_sum),
    weathercode: pick(daily.weathercode),
    wind_speed_10m_max: pick(daily.wind_speed_10m_max),
    windgusts_10m_max: pick(daily.windgusts_10m_max),
    winddirection_10m_dominant: pick(daily.winddirection_10m_dominant),
    apparent_temperature_max: pick(daily.apparent_temperature_max),
    apparent_temperature_min: pick(daily.apparent_temperature_min),
    sunshine_duration: pick(daily.sunshine_duration),
    daylight_duration: pick(daily.daylight_duration),
  };
}
async function loadForYear(city: string, year: number): Promise<{ daily: DailyData; source: "cache" | "recent" | "older" }> {
  const range = yearRange(year);
  const visibleEnd = range.end > todayIso() ? todayIso() : range.end;
  const cache = readCache();
  if (cache && Date.now() - cache.fetchedAt < 24 * 60 * 60 * 1000 && cache.city === city && range.start >= cache.start && visibleEnd <= cache.end) {
    return { daily: mergeAndFilter(cache.daily, range.start, visibleEnd), source: "cache" };
  }
  const recentStart = subtractYears(todayIso(), 5);
  if (range.start >= recentStart) {
    const start = recentStart;
    const end = todayIso();
    const daily = await fetchDaily(city, start, end);
    writeCache({ city, start, end, fetchedAt: Date.now(), daily });
    return { daily: mergeAndFilter(daily, range.start, range.end < end ? range.end : end), source: "recent" };
  }
  const end = range.end > todayIso() ? todayIso() : range.end;
  const daily = await fetchDaily(city, range.start, end);
  // سال‌های قدیمی فقط برای همین مشاهده دریافت می‌شوند و در حافظه دائمی ذخیره نمی‌شوند.
  return { daily, source: "older" };
}
function persianMonthFromIso(date: string): number {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { month: "numeric", timeZone: "UTC" }).formatToParts(new Date(date + "T12:00:00Z"));
  return Number(parts.find((p) => p.type === "month")?.value);
}
function buildDays(daily: DailyData): DayRecord[] {
  return daily.time.map((date, i) => ({
    date,
    month: persianMonthFromIso(date),
    tmean: daily.temperature_2m_mean[i] ?? null,
    tmax: daily.temperature_2m_max[i] ?? null,
    tmin: daily.temperature_2m_min[i] ?? null,
    precip: daily.precipitation_sum[i] ?? null,
    snow: daily.snowfall_sum[i] ?? null,
    windMax: daily.wind_speed_10m_max[i] ?? null,
    gust: daily.windgusts_10m_max[i] ?? null,
    windDir: daily.winddirection_10m_dominant[i] ?? null,
    appMax: daily.apparent_temperature_max[i] ?? null,
    appMin: daily.apparent_temperature_min[i] ?? null,
    sunshine: daily.sunshine_duration[i] ?? null,
    daylight: daily.daylight_duration[i] ?? null,
    code: daily.weathercode[i] ?? null,
  }));
}

function drawCharts(months: MonthStat[]): void {
  const tempValues = months.map((m) => m.mean);
  const valid = tempValues.filter((v): v is number => v !== null);
  const dataMin = valid.length ? Math.min(...valid) : 0;
  const dataMax = valid.length ? Math.max(...valid) : 10;
  const range = Math.max(8, dataMax - dataMin);
  const min = Math.floor((dataMin - range * 0.12) / 5) * 5;
  const max = Math.ceil((dataMax + range * 0.12) / 5) * 5;
  const chartTop = 34;
  const chartBottom = 158;
  const chartHeight = chartBottom - chartTop;
  const chartLeft = 76;
  const chartRight = 646;
  const points = tempValues.map((v, i) => {
    const x = chartLeft + i * ((chartRight - chartLeft) / 11);
    const y = v === null ? chartBottom : chartBottom - ((v - min) / Math.max(1, max - min)) * chartHeight;
    return { x, y, v };
  });
  const line = points.filter((p) => p.v !== null).map((p) => `${p.x},${p.y}`).join(" ");
  const temperatureColor = (value: number | null): string => {
    if (value === null) return "#94a3b8";
    if (value <= 0) return "#2563eb";
    if (value <= 10) return "#0ea5e9";
    if (value <= 18) return "#14b8a6";
    if (value <= 25) return "#f59e0b";
    if (value <= 32) return "#f97316";
    return "#dc2626";
  };
  const grid = Array.from({ length: 5 }, (_, i) => {
    const y = chartBottom - (i / 4) * chartHeight;
    return `<line x1="${chartLeft}" y1="${y}" x2="${chartRight}" y2="${y}" class="chart-grid"/>`;
  }).join("");
  $("temperature-chart").innerHTML = `<svg viewBox="0 0 680 210" role="img" aria-label="نمودار میانگین دمای ماهانه بر حسب درجه سانتی‌گراد">
    <defs><linearGradient id="temperature-gradient" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#2563eb"/><stop offset="28%" stop-color="#0ea5e9"/><stop offset="50%" stop-color="#14b8a6"/><stop offset="70%" stop-color="#facc15"/><stop offset="85%" stop-color="#f97316"/><stop offset="100%" stop-color="#dc2626"/></linearGradient></defs>
    <text x="20" y="20" class="chart-unit">°C</text>
    ${grid}
    <polyline points="${line}" class="temp-line"/>
    ${points.map((p,i)=>`<circle cx="${p.x}" cy="${p.y}" r="4.5" class="temp-dot" style="fill:${temperatureColor(p.v)}"/><text x="${p.x}" y="187" class="chart-month">${MONTHS[i].slice(0,3)}</text>`).join("")}
  </svg>`;
  const maxRain = Math.max(1, ...months.map((m) => m.rain ?? 0));
  $("rain-chart").innerHTML = months.map((m) => `<div class="rain-col" title="${m.label}: ${fmt(m.rain)} میلی‌متر"><span class="rain-value">${m.rain === null ? "—" : fmt(m.rain,0)}</span><div class="rain-bar" style="height:${m.rain === null ? 0 : Math.max(2,m.rain/maxRain*100)}%"></div><span class="rain-month">${m.label.slice(0,3)}</span></div>`).join("");
}

function renderHeatmap(days: DayRecord[]): void {
  const host = $("heatmap");
  if (!days.length) { host.innerHTML = ""; return; }
  const first = new Date(days[0].date + "T12:00:00Z");
  const offset = (first.getUTCDay() + 1) % 7; // شنبه = ۰
  const cells: (DayRecord | null)[] = [...Array.from({ length: offset }, () => null), ...days];
  const totalWeeks = Math.max(1, Math.ceil(cells.length / 7));
  const cellsHtml = cells.map((day) => {
    if (!day) return `<span class="hm-cell hm-cell--pad" aria-hidden="true"></span>`;
    const background = day.tmax === null ? "" : `background:${heatColor(day.tmax, -10, 45)}`;
    const parts = [fmtDay(day.date)];
    if (day.tmax !== null) parts.push(`بیشینه ${fmt(day.tmax)}°`);
    if (day.tmin !== null) parts.push(`کمینه ${fmt(day.tmin)}°`);
    if (day.precip !== null && day.precip >= 1) parts.push(`بارش ${fmt(day.precip,0)} میلی‌متر`);
    return `<span class="hm-cell${day.tmax === null ? " hm-cell--empty" : ""}" style="${background}" title="${parts.join(" — ")}"></span>`;
  }).join("");
  const monthLabels = MONTHS.map((label, monthIndex) => {
    const firstCell = cells.findIndex((day) => day !== null && day.month === monthIndex + 1);
    if (firstCell < 0) return "";
    let lastCell = firstCell;
    for (let i = firstCell; i < cells.length; i += 1) {
      if (cells[i] !== null && cells[i]?.month === monthIndex + 1) lastCell = i;
    }
    // برچسب وسط گستره‌ی همان ماه می‌ایستد
    const centerWeek = ((firstCell + lastCell) / 2 / 7);
    const left = (centerWeek / totalWeeks) * 100;
    return `<span class="hm-month" style="left:${left}%">${label.slice(0,3)}</span>`;
  }).join("");
  const gridWidth = totalWeeks * 15 - 3;
  host.innerHTML = `<div class="heatmap-scroll" dir="ltr"><div class="hm-months" style="width:${gridWidth}px">${monthLabels}</div><div class="heatmap-grid">${cellsHtml}</div></div>
    <div class="hm-legend"><span>سرد</span><i class="hm-gradient"></i><span>گرم</span><span class="hm-legend-title">دمای بیشینه‌ی هر روز — روی هر خانه بایست تا جزئیات را ببینی</span></div>`;
}

function renderCumulative(days: DayRecord[]): void {
  const series = cumulativeRain(days);
  const host = $("cumulative-chart");
  if (!series.length) { host.innerHTML = ""; return; }
  const max = Math.max(1, series[series.length - 1].total);
  const W = 680, H = 150, left = 34, right = 12, top = 22, bottom = 26;
  const x = (i: number): number => left + (series.length <= 1 ? 0 : (i / (series.length - 1)) * (W - left - right));
  const y = (value: number): number => H - bottom - (value / max) * (H - top - bottom);
  const points = series.map((p, i) => `${x(i).toFixed(1)},${y(p.total).toFixed(1)}`);
  const area = `M ${x(0).toFixed(1)},${(H - bottom).toFixed(1)} L ${points.join(" L ")} L ${x(series.length - 1).toFixed(1)},${(H - bottom).toFixed(1)} Z`;
  // برچسب ماه‌ها وسط همان ماه می‌ایستد تا با نمودار میله‌ای ماهانه هم‌راستا باشد
  const monthSpans = new Map<number, { first: number; last: number }>();
  days.forEach((day, i) => {
    const span = monthSpans.get(day.month);
    if (span) span.last = i;
    else monthSpans.set(day.month, { first: i, last: i });
  });
  const monthTicks = [...monthSpans.entries()].map(([month, span]) => {
    const mid = (span.first + span.last) / 2;
    return `<line x1="${x(span.first).toFixed(1)}" y1="${top}" x2="${x(span.first).toFixed(1)}" y2="${H - bottom}" class="chart-grid"/><text x="${x(mid).toFixed(1)}" y="${H - 8}" class="chart-month">${MONTHS[month - 1].slice(0,3)}</text>`;
  }).join("");
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار بارش تجمعی در طول سال">
    <text x="${left + 6}" y="14" class="chart-unit" text-anchor="middle">${fmt(max,0)}</text>
    <line x1="${left}" y1="${H - bottom}" x2="${W - right}" y2="${H - bottom}" class="chart-axis"/>
    ${monthTicks}
    <path d="${area}" class="cumulative-area"/>
    <polyline points="${points.join(" ")}" class="cumulative-line"/>
  </svg>`;
  $("cumulative-note").textContent = `مجموع بارش این سال ${fmt(max,0)} میلی‌متر است؛ هر پرش دقیقاً همان ماهی است که در نمودار میله‌ای بارش ماهانه می‌بینی.`;
}

function renderWeather(summary: YearSummary): void {
  const counts = summary.weatherCounts;
  const categories = (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => (counts[c] ?? 0) > 0);
  const total = categories.reduce((acc, c) => acc + (counts[c] ?? 0), 0);
  const bar = $("weather-bar");
  const legend = $("weather-legend");
  if (!total) {
    bar.innerHTML = "";
    legend.innerHTML = `<p class="muted-note">داده‌ای برای ترکیب هوای این سال ثبت نشده است.</p>`;
    return;
  }
  bar.innerHTML = categories.map((c) => {
    const count = counts[c] ?? 0;
    return `<span class="wseg" style="flex:${count};background:${CATEGORY_COLORS[c]}" title="${CATEGORY_LABELS[c]}: ${fmt(count,0)} روز"></span>`;
  }).join("");
  legend.innerHTML = categories.map((c) => {
    const count = counts[c] ?? 0;
    const percent = Math.round((count / total) * 100);
    return `<span class="wlegend-item"><i style="background:${CATEGORY_COLORS[c]}"></i>${CATEGORY_LABELS[c]} — ${fmt(count,0)} روز (${fmt(percent,0)}٪)</span>`;
  }).join("");
}

function renderWind(summary: YearSummary, days: DayRecord[]): void {
  const stats: string[] = [];
  if (summary.dominantWind !== null) {
    stats.push(`<span>جهت غالب باد</span><strong>${windDirectionLabel(summary.dominantWind)}</strong>`);
  }
  if (summary.maxGust && summary.maxGust.gust !== null) {
    stats.push(`<span>طوفانی‌ترین روز</span><strong>${fmt(summary.maxGust.gust,0)} کیلومتر/ساعت</strong><small>${fmtDay(summary.maxGust.date)}</small>`);
  }
  const windiest = extremeDay(days, "windMax", "max");
  if (windiest && windiest.windMax !== null) {
    stats.push(`<span>بیشترین باد پایدار</span><strong>${fmt(windiest.windMax,0)} کیلومتر/ساعت</strong><small>${fmtDay(windiest.date)}</small>`);
  }
  $("wind-stats").innerHTML = stats.length ? stats.map((s) => `<div class="wind-stat">${s}</div>`).join("") : `<p class="muted-note">داده‌ی باد برای این سال ثبت نشده است.</p>`;
  const bins = windRoseBins(days);
  const maxBin = Math.max(1, ...bins);
  const spokes = bins.map((count, k) => {
    const rad = (k * 45 * Math.PI) / 180;
    const length = 14 + (count / maxBin) * 52;
    const x2 = 80 + Math.sin(rad) * length;
    const y2 = 80 - Math.cos(rad) * length;
    return `<line x1="80" y1="80" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="rose-spoke" style="opacity:${count ? 0.45 + 0.55 * (count / maxBin) : 0.12}"><title>${fmt(count,0)} روز</title></line>`;
  }).join("");
  $("wind-rose").innerHTML = `<svg viewBox="0 0 160 160" role="img" aria-label="گل رز جهت غالب باد">
    ${spokes}
    <circle cx="80" cy="80" r="3" class="rose-hub"/>
    <text x="80" y="12" class="rose-label">شمال</text>
    <text x="152" y="84" class="rose-label">شرق</text>
    <text x="80" y="158" class="rose-label">جنوب</text>
    <text x="8" y="84" class="rose-label">غرب</text>
  </svg>`;
}

function renderSunshine(months: MonthStat[]): void {
  const maxSun = Math.max(1, ...months.map((m) => m.sunshineHours ?? 0));
  $("sunshine-chart").innerHTML = months.map((m) => `<div class="rain-col" title="${m.label}: ${fmt(m.sunshineHours,0)} ساعت"><span class="rain-value">${m.sunshineHours === null ? "—" : fmt(m.sunshineHours,0)}</span><div class="rain-bar rain-bar--sun" style="height:${m.sunshineHours === null ? 0 : Math.max(2,m.sunshineHours/maxSun*100)}%"></div><span class="rain-month">${m.label.slice(0,3)}</span></div>`).join("");
}

function renderDaylight(months: MonthStat[], summary: YearSummary): void {
  const maxDaylight = Math.max(1, ...months.map((m) => m.daylightAvgHours ?? 0));
  $("daylight-chart").innerHTML = months.map((m) => `<div class="rain-col" title="${m.label}: ${fmt(m.daylightAvgHours)} ساعت نور روز"><span class="rain-value">${m.daylightAvgHours === null ? "—" : fmt(m.daylightAvgHours)}</span><div class="rain-bar rain-bar--day" style="height:${m.daylightAvgHours === null ? 0 : Math.max(2,m.daylightAvgHours/maxDaylight*100)}%"></div><span class="rain-month">${m.label.slice(0,3)}</span></div>`).join("");
  const parts: string[] = [];
  if (summary.longestDay && summary.longestDay.daylight !== null) {
    parts.push(`بلندترین روز سال ${fmt(summary.longestDay.daylight / 3600)} ساعت نور داشت (${fmtDay(summary.longestDay.date)})`);
  }
  if (summary.shortestDay && summary.shortestDay.daylight !== null) {
    parts.push(`کوتاه‌ترین روز ${fmt(summary.shortestDay.daylight / 3600)} ساعت (${fmtDay(summary.shortestDay.date)})`);
  }
  if (summary.totals.daylightHours > 0) {
    const share = Math.round((summary.totals.sunshineHours / summary.totals.daylightHours) * 100);
    parts.push(`به‌طور میانگین ${fmt(share,0)}٪ از طول روز آفتابی بود`);
  }
  $("daylight-note").textContent = parts.length ? parts.join("؛ ") + "." : "داده‌ای برای طول روز این سال ثبت نشده است.";
}

function spanNote(span: Span, empty: string): string {
  return span.length > 0 && span.start && span.end
    ? `${fmt(span.length,0)} روز — از ${fmtDay(span.start)} تا ${fmtDay(span.end)}`
    : empty;
}

function renderRecords(summary: YearSummary): void {
  const cards: { title: string; value: string; note: string }[] = [
    {
      title: "طولانی‌ترین دوره‌ی خشک",
      value: spanNote(summary.longestDry, "ثبت نشده"),
      note: "پیوسته بدون بارش قابل توجه (کمتر از ۱ میلی‌متر)",
    },
    {
      title: "طولانی‌ترین موج گرما",
      value: spanNote(summary.longestHeat, "رخ نداد"),
      note: `پیوسته با بیشینه‌ی ${fmt(HEAT_THRESHOLD,0)} درجه یا بالاتر`,
    },
    {
      title: "آخرین یخبندان بهاره",
      value: summary.frost.lastSpringFrost ? fmtDay(summary.frost.lastSpringFrost) : "ثبت نشده",
      note: "آخرین شب با دمای زیر صفر در نیمه‌ی اول سال",
    },
    {
      title: "اولین یخبندان پاییزه",
      value: summary.frost.firstAutumnFrost ? fmtDay(summary.frost.firstAutumnFrost) : "ثبت نشده",
      note: "اولین شب با دمای زیر صفر در نیمه‌ی دوم سال",
    },
    {
      title: "روزهای بالای ۳۵ درجه",
      value: `${fmt(summary.totals.hotDays,0)} روز`,
      note: "شمار روزهایی که بیشینه‌ی دما به ۳۵ درجه رسید",
    },
    {
      title: "روزهای یخبندان شبانه",
      value: `${fmt(summary.totals.freezingDays,0)} روز`,
      note: "شمار روزهایی که کمینه‌ی دما زیر صفر بود",
    },
    {
      title: "گرم‌ترین «حس‌شده»",
      value: summary.feelsHot && summary.feelsHot.appMax !== null ? `${fmt(summary.feelsHot.appMax)}°` : "—",
      note: summary.feelsHot ? fmtDay(summary.feelsHot.date) : "احساس دما (Apparent)",
    },
    {
      title: "سردترین «حس‌شده»",
      value: summary.feelsCold && summary.feelsCold.appMin !== null ? `${fmt(summary.feelsCold.appMin)}°` : "—",
      note: summary.feelsCold ? fmtDay(summary.feelsCold.date) : "احساس دما (Apparent)",
    },
  ];
  $("record-cards").innerHTML = cards.map((card) => `<article class="record-card"><span>${card.title}</span><strong>${card.value}</strong><small>${card.note}</small></article>`).join("");
}

function renderNarrative(city: string, months: MonthStat[], summary: YearSummary): void {
  const withMean = months.filter((m) => m.mean !== null);
  const withRain = months.filter((m) => m.rain !== null);
  const sentences: string[] = [];
  const warmest = [...withMean].sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0))[0];
  const coldest = [...withMean].sort((a, b) => (a.mean ?? 0) - (b.mean ?? 0))[0];
  if (warmest && coldest) {
    sentences.push(`در ${city}، گرم‌ترین ماه ${warmest.label} با میانگین ${fmt(warmest.mean)} درجه و سردترین ماه ${coldest.label} با میانگین ${fmt(coldest.mean)} درجه بود.`);
  }
  const wettest = [...withRain].sort((a, b) => (b.rain ?? 0) - (a.rain ?? 0))[0];
  const driest = [...withRain].sort((a, b) => (a.rain ?? 0) - (b.rain ?? 0))[0];
  if (wettest && driest && summary.totals.rain > 0) {
    const driestText = (driest.rain ?? 0) < 1 ? "بدون بارش" : `${fmt(driest.rain,0)} میلی‌متر`;
    sentences.push(`مجموع بارش سال ${fmt(summary.totals.rain,0)} میلی‌متر ثبت شد؛ مرطوب‌ترین ماه ${wettest.label} (${fmt(wettest.rain,0)} میلی‌متر) و خشک‌ترین ماه ${driest.label} (${driestText}).`);
    const seasons: { name: string; months: number[] }[] = [
      { name: "بهار", months: [0, 1, 2] },
      { name: "تابستان", months: [3, 4, 5] },
      { name: "پاییز", months: [6, 7, 8] },
      { name: "زمستان", months: [9, 10, 11] },
    ];
    const seasonTotals = seasons.map((season) => ({
      name: season.name,
      total: season.months.reduce((acc, index) => acc + (months[index].rain ?? 0), 0),
    }));
    const topSeason = [...seasonTotals].sort((a, b) => b.total - a.total)[0];
    if (topSeason && topSeason.total > 0) {
      sentences.push(`بیشترین سهم بارش (${fmt(Math.round((topSeason.total / summary.totals.rain) * 100),0)}٪) متعلق به ${topSeason.name} بود.`);
    }
  }
  if (summary.totals.snow > 0) {
    sentences.push(`بارش برف سال ${fmt(summary.totals.snow,0)} میلی‌متر در ${fmt(summary.totals.snowyDays,0)} روز برفی ثبت شد.`);
  }
  sentences.push(`${fmt(summary.totals.hotDays,0)} روز دمای بیشینه به ${fmt(HEAT_THRESHOLD,0)} درجه یا بالاتر رسید و ${fmt(summary.totals.freezingDays,0)} روز یخبندان شبانه ثبت شد.`);
  if (summary.hottest && summary.hottest.tmax !== null) {
    sentences.push(`گرم‌ترین روز ${fmtDay(summary.hottest.date)} با ${fmt(summary.hottest.tmax)} درجه بود${summary.coldest && summary.coldest.tmin !== null ? ` و سردترین روز ${fmtDay(summary.coldest.date)} با ${fmt(summary.coldest.tmin)} درجه ثبت شد` : ""}.`);
  }
  $("plain-summary").textContent = sentences.length ? sentences.join(" ") : "برای این سال داده قابل‌نمایشی وجود ندارد.";
}

function renderMonthDetail(month: MonthStat): void {
  const panel = $("month-detail");
  panel.hidden = false;
  $("month-detail-title").textContent = `گزارش روزانه‌ی ${month.label}`;
  const hottest = extremeDay(month.days, "tmax", "max");
  const coldest = extremeDay(month.days, "tmin", "min");
  const wettest = extremeDay(month.days, "precip", "max");
  const chips: string[] = [];
  if (hottest && hottest.tmax !== null) chips.push(`<span class="chip">گرم‌ترین روز: ${fmtDay(hottest.date)} — ${fmt(hottest.tmax)}°</span>`);
  if (coldest && coldest.tmin !== null) chips.push(`<span class="chip">سردترین روز: ${fmtDay(coldest.date)} — ${fmt(coldest.tmin)}°</span>`);
  if (wettest && wettest.precip !== null && wettest.precip > 0) chips.push(`<span class="chip">مرطوب‌ترین روز: ${fmtDay(wettest.date)} — ${fmt(wettest.precip)} میلی‌متر</span>`);
  chips.push(`<span class="chip">جمع بارش ماه: ${fmt(month.rain,0)} میلی‌متر</span>`);
  chips.push(`<span class="chip">روزهای بارانی: ${month.rainyDays === null ? "—" : fmt(month.rainyDays,0)}</span>`);
  $("month-detail-chips").innerHTML = chips.join("");
  const days = month.days;
  const W = 680, H = 210, left = 40, right = 16, tempTop = 26, tempBottom = 138, rainTop = 152, rainBottom = 196;
  const temps = days.flatMap((d) => [d.tmax, d.tmin]).filter((v): v is number => v !== null);
  const lo = temps.length ? Math.floor(Math.min(...temps) - 2) : 0;
  const hi = temps.length ? Math.ceil(Math.max(...temps) + 2) : 10;
  const span = Math.max(8, hi - lo);
  const x = (i: number): number => left + (days.length <= 1 ? 0 : (i / (days.length - 1)) * (W - left - right));
  const yTemp = (value: number): number => tempBottom - ((value - lo) / span) * (tempBottom - tempTop);
  const maxRain = Math.max(1, ...days.map((d) => d.precip ?? 0));
  const line = (key: "tmax" | "tmin"): string => days
    .map((d, i) => ({ v: d[key], i }))
    .filter((p) => p.v !== null)
    .map((p) => `${x(p.i).toFixed(1)},${yTemp(p.v ?? 0).toFixed(1)}`)
    .join(" ");
  const barWidth = Math.max(3, Math.min(16, ((W - left - right) / Math.max(1, days.length)) * 0.55));
  const rainBars = days.map((d, i) => {
    if (d.precip === null || d.precip <= 0) return "";
    const height = (d.precip / maxRain) * (rainBottom - rainTop);
    return `<rect x="${(x(i) - barWidth / 2).toFixed(1)}" y="${(rainBottom - height).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height.toFixed(1)}" rx="2" class="day-rain-bar"><title>${fmtDay(d.date)}: ${fmt(d.precip)} میلی‌متر</title></rect>`;
  }).join("");
  const ticks = days.map((d, i) => (i === 0 || (i + 1) % 5 === 0 || i === days.length - 1)
    ? `<text x="${x(i).toFixed(1)}" y="${H - 4}" class="chart-month">${fmt(i + 1,0)}</text>`
    : "").join("");
  $("month-detail-chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار روزانه‌ی دما و بارش ${month.label}">
    <text x="6" y="18" class="chart-unit">°C</text>
    <line x1="${left}" y1="${rainBottom}" x2="${W - right}" y2="${rainBottom}" class="chart-axis"/>
    <polyline points="${line("tmax")}" class="day-line day-line--max"/>
    <polyline points="${line("tmin")}" class="day-line day-line--min"/>
    ${rainBars}
    ${ticks}
    <g transform="translate(${W - 250}, 16)"><line x1="0" y1="0" x2="18" y2="0" class="day-line day-line--max"/><text x="24" y="4" class="chart-month">بیشینه</text><line x1="90" y1="0" x2="108" y2="0" class="day-line day-line--min"/><text x="114" y="4" class="chart-month">کمینه</text><rect x="180" y="-4" width="10" height="8" rx="2" class="day-rain-bar"/><text x="196" y="4" class="chart-month">بارش</text></g>
  </svg>`;
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

let currentMonths: MonthStat[] = [];

function render(daily: DailyData, city: string, year: number, source: string): void {
  const days = buildDays(daily);
  const months = monthly(days);
  currentMonths = months;
  const summary = summarizeYear(days);
  $("report-title").textContent = `گزارش آب‌وهوای ${city}`;
  $("report-subtitle").textContent = `سال ${numberFormat.format(year)}`;
  $("average-temp").textContent = (() => {
    const means = days.map((d) => d.tmean).filter((v): v is number => v !== null && Number.isFinite(v));
    return fmt(means.length ? means.reduce((a, b) => a + b, 0) / means.length : null) + "°";
  })();
  const maxes = days.map((d) => d.tmax).filter((v): v is number => v !== null);
  const mins = days.map((d) => d.tmin).filter((v): v is number => v !== null);
  $("max-temp").textContent = (maxes.length ? fmt(Math.max(...maxes)) : "—") + "°";
  $("min-temp").textContent = (mins.length ? fmt(Math.min(...mins)) : "—") + "°";
  $("total-rain").textContent = fmt(summary.totals.rain, 0) + " mm";
  $("rainy-days").textContent = days.some((d) => d.precip !== null) ? fmt(summary.totals.rainyDays, 0) + " روز" : "—";
  $("total-snow").textContent = days.some((d) => d.snow !== null)
    ? fmt(summary.totals.snow, 0) + " mm"
    : "—";
  $("snowy-days").textContent = days.some((d) => d.snow !== null) ? `${fmt(summary.totals.snowyDays,0)} روز برفی` : "داده‌ای ثبت نشده";
  $("sunshine-total").textContent = days.some((d) => d.sunshine !== null) ? fmt(summary.totals.sunshineHours, 0) + " ساعت" : "—";
  // حالت‌های هوشمند کارت‌ها: شدت گرما، یخبندان و نبودِ برف
  const maxCard = $("card-max");
  const maxVal = maxes.length ? Math.max(...maxes) : null;
  maxCard.dataset.hot = maxVal === null ? "" : maxVal >= 35 ? "high" : maxVal >= 25 ? "mid" : "low";
  $("card-min").dataset.freezing = mins.length && Math.min(...mins) < 0 ? "true" : "false";
  $("card-snow").dataset.empty = summary.totals.snow <= 0 ? "true" : "false";
  renderNarrative(city, months, summary);
  renderHeatmap(days);
  drawCharts(months);
  renderCumulative(days);
  renderWeather(summary);
  renderWind(summary, days);
  renderSunshine(months);
  renderDaylight(months, summary);
  renderRecords(summary);
  $("monthly-rows").innerHTML = months.map((m) => `<tr data-month="${m.month}" tabindex="0" role="button" title="نمایش جزئیات روزانه‌ی ${m.label}"><th>${m.label}</th><td>${fmt(m.mean)}°</td><td>${fmt(m.max)}°</td><td>${fmt(m.min)}°</td><td>${fmt(m.rain,0)}</td><td>${fmt(m.snow,0)}</td><td>${m.rainyDays === null ? "—" : fmt(m.rainyDays,0)}</td></tr>`).join("");
  $("month-detail").hidden = true;
  $("data-note").textContent = source === "older"
    ? "این سال مستقیماً از آرشیو دریافت شد و در حافظه بلندمدت مرورگر ذخیره نشد."
    : source === "cache" ? "این گزارش از اطلاعات ذخیره‌شده پنج سال اخیر نمایش داده شده است." : "اطلاعات پنج سال اخیر دریافت و در حافظه همین مرورگر ذخیره شد.";
  results.hidden = false;
}
function setStatus(message: string, error = false): void {
  status.textContent = message;
  status.classList.toggle("is-error", error);
}
function openMonthDetail(monthNumber: number): void {
  const month = currentMonths.find((m) => m.month === monthNumber);
  if (month && month.days.length) renderMonthDetail(month);
}
function init(): void {
  const nowYear = persianYear(new Date());
  CITIES.forEach((city) => {
    const option = document.createElement("option");
    option.value = city.name;
    option.textContent = city.name + " — " + city.province;
    citySelect.append(option);
  });
  for (let year = nowYear; year >= 1319; year--) {
    const option = document.createElement("option");
    option.value = String(year);
    option.textContent = numberFormat.format(year);
    yearSelect.append(option);
  }
  const params = new URLSearchParams(window.location.search);
  const requestedCity = params.get("city");
  const requestedYear = params.get("year");
  citySelect.value = requestedCity && CITIES.some((city) => city.name === requestedCity) ? requestedCity : "تهران";
  yearSelect.value = requestedYear && Number(requestedYear) >= 1319 && Number(requestedYear) <= nowYear
    ? requestedYear
    : String(nowYear);
  let savedTheme: string | null = null;
  try { savedTheme = localStorage.getItem("havache-theme"); } catch { /* storage is optional */ }
  const prefersDark = typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = savedTheme === "dark" || (savedTheme !== "light" && prefersDark) ? "dark" : "light";
  themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("havache-theme", next); } catch { /* ignore */ }
  });
  $("monthly-rows").addEventListener("click", (event) => {
    const row = (event.target as HTMLElement).closest("tr");
    const month = Number(row?.getAttribute("data-month"));
    if (month) openMonthDetail(month);
  });
  $("monthly-rows").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = (event.target as HTMLElement).closest("tr");
    const month = Number(row?.getAttribute("data-month"));
    if (month) {
      event.preventDefault();
      openMonthDetail(month);
    }
  });
  $("month-detail-close").addEventListener("click", () => { $("month-detail").hidden = true; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    results.hidden = true;
    const city = citySelect.value;
    const year = Number(yearSelect.value);
    setStatus("در حال دریافت گزارش…");
    const submit = form.querySelector("button[type=submit]") as HTMLButtonElement;
    submit.disabled = true;
    try {
      const result = await loadForYear(city, year);
      render(result.daily, city, year, result.source);
      setStatus("گزارش آماده است.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "خطای نامشخص در دریافت اطلاعات.", true);
    } finally { submit.disabled = false; }
  });
  if (requestedCity || requestedYear) form.requestSubmit();
}
init();
