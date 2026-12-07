import { CITIES } from "../shared/cities.js";
import { toFaDigits } from "./faDigits.js";
import { todayInZone } from "./time.js";

type DailyData = {
  time: string[];
  temperature_2m_mean: (number | null)[];
  temperature_2m_max: (number | null)[];
  temperature_2m_min: (number | null)[];
  precipitation_sum: (number | null)[];
};
type ArchiveResponse = { daily?: DailyData; error?: boolean; reason?: string };
type CachedRecent = { city: string; start: string; end: string; fetchedAt: number; daily: DailyData };
type MonthSummary = { month: number; label: string; mean: number | null; max: number | null; min: number | null; rain: number | null; rainyDays: number | null };

const CACHE_KEY = "havache:reports:recent:v1";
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
async function fetchDaily(cityName: string, start: string, end: string): Promise<DailyData> {
  const city = CITIES.find((item) => item.name === cityName);
  if (!city) throw new Error("لطفاً یک شهر معتبر انتخاب کنید.");
  const url = new URL(API);
  url.searchParams.set("latitude", String(city.lat));
  url.searchParams.set("longitude", String(city.lon));
  url.searchParams.set("start_date", start);
  url.searchParams.set("end_date", end);
  url.searchParams.set("daily", "temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum");
  url.searchParams.set("timezone", "Asia/Tehran");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("precipitation_unit", "mm");
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("دریافت اطلاعات با خطا روبه‌رو شد. کمی بعد دوباره تلاش کنید.");
  const data = await response.json() as ArchiveResponse;
  if (data.error || !data.daily?.time?.length) throw new Error(data.reason || "برای این بازه اطلاعاتی پیدا نشد.");
  return data.daily;
}
function mergeAndFilter(daily: DailyData, start: string, end: string): DailyData {
  const indices = daily.time.map((d, i) => ({ d, i })).filter(({ d }) => d >= start && d <= end);
  const pick = (values: (number | null)[]) => indices.map(({ i }) => values[i] ?? null);
  return {
    time: indices.map(({ d }) => d),
    temperature_2m_mean: pick(daily.temperature_2m_mean),
    temperature_2m_max: pick(daily.temperature_2m_max),
    temperature_2m_min: pick(daily.temperature_2m_min),
    precipitation_sum: pick(daily.precipitation_sum),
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
function average(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return valid.length ? valid.reduce((a,b) => a+b, 0) / valid.length : null;
}
function sum(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return valid.length ? valid.reduce((total, value) => total + value, 0) : null;
}
function summarize(daily: DailyData): MonthSummary[] {
  return MONTHS.map((label, index) => {
    const rows = daily.time.map((date, i) => ({ date, i })).filter(({ date }) => {
      const month = persianMonthFromIso(date);
      return month === index + 1;
    });
    const pick = (values: (number | null)[]) => rows.map(({ i }) => values[i] ?? null);
    const rainValues = pick(daily.precipitation_sum);
    const temps = pick(daily.temperature_2m_mean);
    const maxes = pick(daily.temperature_2m_max).filter((v): v is number => v !== null);
    const mins = pick(daily.temperature_2m_min).filter((v): v is number => v !== null);
    return {
      month: index + 1,
      label,
      mean: average(temps),
      max: maxes.length ? Math.max(...maxes) : null,
      min: mins.length ? Math.min(...mins) : null,
      rain: sum(rainValues),
      rainyDays: rainValues.some((v) => v !== null) ? rainValues.filter((v) => v !== null && v >= 1).length : null,
    };
  });
}
function persianMonthFromIso(date: string): number {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { month: "numeric", timeZone: "UTC" }).formatToParts(new Date(date + "T12:00:00Z"));
  return Number(parts.find((p) => p.type === "month")?.value);
}
/** ارقام فارسی با جداکننده‌ی اعشار فارسی — هماهنگ با بقیه‌ی رابط */
function fmt(value: number | null, digits = 1): string { return value === null ? "—" : toFaDigits(value.toFixed(digits)); }
const yearNumberFormat = new Intl.NumberFormat("fa-IR", { useGrouping: false });
function drawCharts(months: MonthSummary[]): void {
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
function render(daily: DailyData, city: string, year: number, source: string): void {
  const months = summarize(daily);
  const means = daily.temperature_2m_mean;
  const maxes = daily.temperature_2m_max.filter((v): v is number => v !== null);
  const mins = daily.temperature_2m_min.filter((v): v is number => v !== null);
  const rain = sum(daily.precipitation_sum);
  const rainyDays = daily.precipitation_sum.some((v) => v !== null) ? daily.precipitation_sum.filter((v) => v !== null && v >= 1).length : null;
  $("report-title").textContent = `گزارش آب‌وهوای ${city}`;
  $("report-subtitle").textContent = `سال ${yearNumberFormat.format(year)}`;
  $("average-temp").textContent = fmt(average(means)) + "°";
  $("max-temp").textContent = (maxes.length ? fmt(Math.max(...maxes)) : "—") + "°";
  $("min-temp").textContent = (mins.length ? fmt(Math.min(...mins)) : "—") + "°";
  $("total-rain").textContent = fmt(rain,0) + " mm";
  $("rainy-days").textContent = rainyDays === null ? "—" : rainyDays.toLocaleString("fa-IR") + " روز";
  const warmest = [...months].filter((m) => m.mean !== null).sort((a,b) => (b.mean ?? 0)-(a.mean ?? 0))[0];
  const wettest = [...months].filter((m) => m.rain !== null).sort((a,b) => (b.rain ?? 0)-(a.rain ?? 0))[0];
  $("plain-summary").textContent = daily.time.length
    ? `در ${city}، گرم‌ترین ماه ${warmest?.label ?? "نامشخص"} بوده و بیشترین بارندگی در ${wettest?.label ?? "نامشخص"} ثبت شده است.`
    : "برای این سال داده قابل‌نمایشی وجود ندارد.";
  $("data-note").textContent = source === "older"
    ? "این سال مستقیماً از آرشیو دریافت شد و در حافظه بلندمدت مرورگر ذخیره نشد."
    : source === "cache" ? "این گزارش از اطلاعات ذخیره‌شده پنج سال اخیر نمایش داده شده است." : "اطلاعات پنج سال اخیر دریافت و در حافظه همین مرورگر ذخیره شد.";
  $("monthly-rows").innerHTML = months.map((m) => `<tr><th>${m.label}</th><td>${fmt(m.mean)}°</td><td>${fmt(m.max)}°</td><td>${fmt(m.min)}°</td><td>${fmt(m.rain,0)}</td><td>${m.rainyDays === null ? "—" : m.rainyDays.toLocaleString("fa-IR")}</td></tr>`).join("");
  drawCharts(months);
  results.hidden = false;
}
function setStatus(message: string, error = false): void {
  status.textContent = message;
  status.classList.toggle("is-error", error);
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
    option.textContent = yearNumberFormat.format(year);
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
