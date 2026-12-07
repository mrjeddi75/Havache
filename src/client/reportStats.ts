/**
 * ابزارهای آماری گزارش سالانه‌ی گزارشات تاریخی.
 * این ماژول عمداً بدون DOM نوشته شده تا منطق رکوردها، دوره‌ها و تجمیع‌ها
 * در تست‌های خودکار قابل بررسی باشد.
 */
import { describeWeatherCode, type Category } from "./weatherCodes";

export interface DayRecord {
  date: string;
  /** ماه شمسی ۱ تا ۱۲ */
  month: number;
  tmean: number | null;
  tmax: number | null;
  tmin: number | null;
  precip: number | null;
  snow: number | null;
  windMax: number | null;
  gust: number | null;
  windDir: number | null;
  appMax: number | null;
  appMin: number | null;
  /** مدت تابش آفتاب بر حسب ثانیه (واحد Open-Meteo) */
  sunshine: number | null;
  /** طول روز بر حسب ثانیه (daylight_duration) */
  daylight: number | null;
  code: number | null;
}

export interface MonthStat {
  month: number;
  label: string;
  mean: number | null;
  /** بیشینه‌ی ثبت‌شده‌ی ماه */
  max: number | null;
  /** کمینه‌ی ثبت‌شده‌ی ماه */
  min: number | null;
  rain: number | null;
  snow: number | null;
  rainyDays: number | null;
  snowyDays: number | null;
  sunshineHours: number | null;
  /** میانگین ساعات طول روز در این ماه */
  daylightAvgHours: number | null;
  days: DayRecord[];
}

export interface Span {
  length: number;
  start: string | null;
  end: string | null;
}

export interface FrostInfo {
  /** آخرین یخبندان بهاره (نیمه‌ی اول سال شمسی) */
  lastSpringFrost: string | null;
  /** اولین یخبندان پاییزه (نیمه‌ی دوم سال شمسی) */
  firstAutumnFrost: string | null;
}

export interface YearSummary {
  totals: {
    rain: number;
    snow: number;
    rainyDays: number;
    snowyDays: number;
    sunshineHours: number;
    daylightHours: number;
    hotDays: number;
    freezingDays: number;
  };
  hottest: DayRecord | null;
  coldest: DayRecord | null;
  maxGust: DayRecord | null;
  feelsHot: DayRecord | null;
  feelsCold: DayRecord | null;
  longestDay: DayRecord | null;
  shortestDay: DayRecord | null;
  longestDry: Span;
  longestHeat: Span;
  frost: FrostInfo;
  weatherCounts: Partial<Record<Category, number>>;
  dominantWind: number | null;
}

export const MONTH_NAMES = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

export const CATEGORY_LABELS: Record<Category, string> = {
  sunny: "صاف",
  cloudy: "ابری",
  fog: "مه‌آلود",
  rain: "بارانی",
  snow: "برفی",
  storm: "طوفانی",
};

export const CATEGORY_COLORS: Record<Category, string> = {
  sunny: "#f59e0b",
  cloudy: "#94a3b8",
  fog: "#a8a29e",
  rain: "#2563eb",
  snow: "#7dd3fc",
  storm: "#7c3aed",
};

export const HEAT_THRESHOLD = 35;
/** روز بارانی/خشک با همان آستانه‌ی جدول ماهانه: بارش ≥ ۱ میلی‌متر */
const WET_DAY_MM = 1;

export function isDryDay(day: DayRecord): boolean {
  return day.precip !== null && day.precip < WET_DAY_MM;
}

export function isHeatDay(day: DayRecord): boolean {
  return day.tmax !== null && day.tmax >= HEAT_THRESHOLD;
}

/** طولانی‌ترین دوره‌ی متوالی که شرط را دارد؛ برای دوره‌ی خشک و موج گرما */
export function longestSpan(days: DayRecord[], predicate: (day: DayRecord) => boolean): Span {
  let best: Span = { length: 0, start: null, end: null };
  let currentLength = 0;
  let currentStart: string | null = null;
  for (const day of days) {
    if (predicate(day)) {
      if (currentLength === 0) currentStart = day.date;
      currentLength += 1;
      if (currentLength > best.length) best = { length: currentLength, start: currentStart, end: day.date };
    } else {
      currentLength = 0;
      currentStart = null;
    }
  }
  return best;
}

export function frostDates(days: DayRecord[]): FrostInfo {
  let lastSpringFrost: string | null = null;
  let firstAutumnFrost: string | null = null;
  for (const day of days) {
    if (day.tmin === null || day.tmin >= 0) continue;
    if (day.month <= 6) lastSpringFrost = day.date;
    else if (firstAutumnFrost === null) firstAutumnFrost = day.date;
  }
  return { lastSpringFrost, firstAutumnFrost };
}

/** میانگین وزنی جهت باد (درجه، ساعت ۱۲ جغرافیایی) با وزن بیشینه‌ی سرعت */
export function dominantWindDir(days: DayRecord[]): number | null {
  let x = 0;
  let y = 0;
  let count = 0;
  for (const day of days) {
    if (day.windDir === null || day.windMax === null || day.windMax <= 0) continue;
    const rad = (day.windDir * Math.PI) / 180;
    x += Math.sin(rad) * day.windMax;
    y += Math.cos(rad) * day.windMax;
    count += 1;
  }
  if (count === 0) return null;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

/** تعداد روزهای هر هشتم جهت (۰=شمال، در جهت عقربه‌های ساعت) */
export function windRoseBins(days: DayRecord[]): number[] {
  const bins = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const day of days) {
    if (day.windDir === null) continue;
    bins[Math.round((((day.windDir % 360) + 360) % 360) / 45) % 8] += 1;
  }
  return bins;
}

function average(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}

function sumOf(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  return valid.length ? valid.reduce((total, value) => total + value, 0) : null;
}

/** روز افراطی (بیشینه/کمینه) برای یکی از فیلدهای عددی */
export function extremeDay(days: DayRecord[], key: "tmax" | "tmin" | "gust" | "windMax" | "appMax" | "appMin" | "daylight" | "precip", mode: "max" | "min"): DayRecord | null {
  let best: DayRecord | null = null;
  for (const day of days) {
    const value = day[key];
    if (value === null || !Number.isFinite(value)) continue;
    if (best === null) { best = day; continue; }
    const bestValue = best[key];
    if (bestValue === null) { best = day; continue; }
    if (mode === "max" ? value > bestValue : value < bestValue) best = day;
  }
  return best;
}

export function monthly(days: DayRecord[]): MonthStat[] {
  return MONTH_NAMES.map((label, index) => {
    const monthDays = days.filter((day) => day.month === index + 1);
    const precipValues = monthDays.map((day) => day.precip);
    const snowValues = monthDays.map((day) => day.snow);
    const sunshineValues = monthDays.map((day) => day.sunshine).filter((v): v is number => v !== null && Number.isFinite(v));
    const daylightValues = monthDays.map((day) => day.daylight).filter((v): v is number => v !== null && Number.isFinite(v));
    const maxes = monthDays.map((day) => day.tmax).filter((v): v is number => v !== null);
    const mins = monthDays.map((day) => day.tmin).filter((v): v is number => v !== null);
    return {
      month: index + 1,
      label,
      mean: average(monthDays.map((day) => day.tmean)),
      max: maxes.length ? Math.max(...maxes) : null,
      min: mins.length ? Math.min(...mins) : null,
      rain: sumOf(precipValues),
      snow: sumOf(snowValues),
      rainyDays: precipValues.some((v) => v !== null) ? precipValues.filter((v) => v !== null && v >= WET_DAY_MM).length : null,
      snowyDays: snowValues.some((v) => v !== null) ? snowValues.filter((v) => v !== null && v >= WET_DAY_MM).length : null,
      sunshineHours: sunshineValues.length ? sunshineValues.reduce((a, b) => a + b, 0) / 3600 : null,
      daylightAvgHours: daylightValues.length ? daylightValues.reduce((a, b) => a + b, 0) / daylightValues.length / 3600 : null,
      days: monthDays,
    };
  });
}

export function summarizeYear(days: DayRecord[]): YearSummary {
  const totals = { rain: 0, snow: 0, rainyDays: 0, snowyDays: 0, sunshineHours: 0, daylightHours: 0, hotDays: 0, freezingDays: 0 };
  const weatherCounts: Partial<Record<Category, number>> = {};
  for (const day of days) {
    totals.rain += day.precip ?? 0;
    totals.snow += day.snow ?? 0;
    if ((day.precip ?? 0) >= WET_DAY_MM) totals.rainyDays += 1;
    if ((day.snow ?? 0) >= WET_DAY_MM) totals.snowyDays += 1;
    totals.sunshineHours += (day.sunshine ?? 0) / 3600;
    totals.daylightHours += (day.daylight ?? 0) / 3600;
    if (day.tmax !== null && day.tmax >= HEAT_THRESHOLD) totals.hotDays += 1;
    if (day.tmin !== null && day.tmin < 0) totals.freezingDays += 1;
    if (day.code !== null) {
      const category = describeWeatherCode(day.code).category;
      weatherCounts[category] = (weatherCounts[category] ?? 0) + 1;
    }
  }
  return {
    totals,
    hottest: extremeDay(days, "tmax", "max"),
    coldest: extremeDay(days, "tmin", "min"),
    maxGust: extremeDay(days, "gust", "max"),
    feelsHot: extremeDay(days, "appMax", "max"),
    feelsCold: extremeDay(days, "appMin", "min"),
    longestDay: extremeDay(days, "daylight", "max"),
    shortestDay: extremeDay(days, "daylight", "min"),
    longestDry: longestSpan(days, isDryDay),
    longestHeat: longestSpan(days, isHeatDay),
    frost: frostDates(days),
    weatherCounts,
    dominantWind: dominantWindDir(days),
  };
}

/** بارش تجمعی از ابتدای سال تا هر روز */
export function cumulativeRain(days: DayRecord[]): { date: string; total: number }[] {
  let total = 0;
  return days.map((day) => {
    total += day.precip ?? 0;
    return { date: day.date, total };
  });
}
