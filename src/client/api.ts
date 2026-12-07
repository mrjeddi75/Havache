import { CITIES } from "../shared/cities.js";
import { TtlCache } from "./cache.js";
import { addDays, cityTimeMs, todayInZone, yearsBefore } from "./time.js";
import type {
  AirQuality,
  ClimateComparison,
  CurrentWeather,
  DailyEntry,
  CityExtreme,
  GeocodeSuggestion,
  HighlightsResponse,
  HourlyEntry,
  WeatherResponse,
} from "./types.js";

/**
 * Talks to Open-Meteo directly from the browser (its endpoints are free,
 * keyless and CORS-enabled), so the whole site is static and can be hosted
 * on GitHub Pages / Cloudflare Pages with no server or database.
 */

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";

const MINUTE = 60 * 1000;
/** اگر Open-Meteo جواب ندهد، صفحه نباید بی‌نهایت اسپین بماند */
const FETCH_TIMEOUT_MS = 12000;

/**
 * fetch with a hard timeout, cancellable from outside via `outer`
 * (the UI aborts in-flight requests when a newer search supersedes them).
 * The timeout and the outer signal are folded into one controller because
 * fetch accepts a single AbortSignal.
 */
function fetchWithTimeout(url: URL | string, outer?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onOuterAbort = () => controller.abort();
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener("abort", onOuterAbort, { once: true });
  }
  return fetch(url, { signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  });
}
const weatherCache = new TtlCache<WeatherResponse>("weather2", 10 * MINUTE);
const suggestionsCache = new TtlCache<GeocodeSuggestion[]>("suggest", 10 * MINUTE);
const highlightsCache = new TtlCache<HighlightsResponse>("highlights", 10 * MINUTE);
// Historical averages barely change within a day — cache generously.
interface ClimateBaseline {
  avgMax: number;
  avgMin: number;
  yearsUsed: number;
}
const climateCache = new TtlCache<ClimateBaseline | null>("climate", 24 * 60 * MINUTE);
// اما شکست‌های موقت (خطای شبکه/سرور) نباید۲۴ ساعت کش شوند؛
// فقط برای مدت کوتاهی «بدون مقایسه» نگه می‌داریم و بعد دوباره تلاش می‌کنیم
const climateFailCache = new TtlCache<null>("climate-fail", 30 * MINUTE);
const CLIMATE_YEARS_BACK = 10;

export const ERROR_CITY_NOT_FOUND = "شهری با این نام پیدا نشد. لطفاً نام را بررسی کنید.";
export const ERROR_CITY_AMBIGUOUS = "چند شهر با این نام پیدا شد. لطفاً یکی از پیشنهادها را همراه استان و کشور انتخاب کنید.";
export const ERROR_UPSTREAM = "دریافت اطلاعات آب‌وهوا با خطا مواجه شد. لطفاً اینترنت خود را بررسی و دوباره تلاش کنید.";

interface OpenMeteoGeocodeResult {
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

interface OpenMeteoGeocodeResponse {
  results?: OpenMeteoGeocodeResult[];
}

/** Pick a result only when the query identifies one unambiguous place. */
export function resolveGeocodeResult(
  results: OpenMeteoGeocodeResult[] | undefined,
  query: string
): GeocodeSuggestion | null {
  if (!results?.length) return null;

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const exactMatches = results.filter((result) => result.name.trim().toLocaleLowerCase() === normalizedQuery);
  let selected: OpenMeteoGeocodeResult;

  if (exactMatches.length === 1) {
    selected = exactMatches[0];
  } else if (exactMatches.length > 1 || results.length > 1) {
    throw new Error(ERROR_CITY_AMBIGUOUS);
  } else {
    selected = results[0];
  }

  return {
    name: selected.name,
    admin1: selected.admin1,
    country: selected.country,
    latitude: selected.latitude,
    longitude: selected.longitude,
    timezone: selected.timezone,
  };
}

interface OpenMeteoForecastResponse {
  utc_offset_seconds: number;
  current: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    pressure_msl: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    weather_code: number;
    is_day: number;
    uv_index: number;
    visibility?: number;
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    weather_code: number[];
    precipitation_probability: number[];
    precipitation: number[];
    is_day: number[];
    visibility?: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
    precipitation_sum: number[];
    sunrise: string[];
    sunset: string[];
    uv_index_max: number[];
    wind_speed_10m_max: number[];
  };
}

interface OpenMeteoAirQualityResponse {
  current?: {
    us_aqi?: number;
    pm2_5?: number;
    pm10?: number;
  };
}

interface OpenMeteoArchiveResponse {
  daily?: {
    time: string[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
  };
}

async function geocodeCity(cityName: string, signal?: AbortSignal): Promise<GeocodeSuggestion | null> {
  const url = new URL(GEOCODE_URL);
  url.searchParams.set("name", cityName);
  // Ask for several candidates so same-name cities are not silently misidentified.
  url.searchParams.set("count", "10");
  url.searchParams.set("language", "fa");
  url.searchParams.set("format", "json");

  const response = await fetchWithTimeout(url, signal);
  if (!response.ok) {
    throw new Error(`Geocoding request failed with status ${response.status}`);
  }

  const data = (await response.json()) as OpenMeteoGeocodeResponse;
  return resolveGeocodeResult(data.results, cityName);
}

async function fetchForecast(location: GeocodeSuggestion, signal?: AbortSignal): Promise<OpenMeteoForecastResponse> {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("timezone", location.timezone);
  url.searchParams.set(
    "current",
    [
      "temperature_2m",
      "apparent_temperature",
      "relative_humidity_2m",
      // فشار سطح دریا (pressure_msl)؛ فشار ایستگاه در شهرهای مرتفع گمراه‌کننده است
      "pressure_msl",
      "wind_speed_10m",
      "wind_direction_10m",
      "weather_code",
      "is_day",
      "uv_index",
      "visibility",
    ].join(",")
  );
  url.searchParams.set(
    "hourly",
    ["temperature_2m", "weather_code", "precipitation_probability", "precipitation", "is_day", "visibility"].join(",")
  );
  url.searchParams.set(
    "daily",
    [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_probability_max",
      "precipitation_sum",
      "sunrise",
      "sunset",
      "uv_index_max",
      "wind_speed_10m_max",
    ].join(",")
  );
  url.searchParams.set("forecast_days", "7");
  url.searchParams.set("wind_speed_unit", "kmh");

  const response = await fetchWithTimeout(url, signal);
  if (!response.ok) {
    throw new Error(`Forecast request failed with status ${response.status}`);
  }
  return (await response.json()) as OpenMeteoForecastResponse;
}

async function fetchAirQuality(location: GeocodeSuggestion, signal?: AbortSignal): Promise<AirQuality | null> {
  try {
    const url = new URL(AIR_QUALITY_URL);
    url.searchParams.set("latitude", String(location.latitude));
    url.searchParams.set("longitude", String(location.longitude));
    url.searchParams.set("current", "us_aqi,pm2_5,pm10");
    url.searchParams.set("timezone", location.timezone);

    const response = await fetchWithTimeout(url, signal);
    if (!response.ok) return null;

    const data = (await response.json()) as OpenMeteoAirQualityResponse;
    const current = data.current;
    if (!current || current.us_aqi === undefined) return null;

    return {
      usAqi: current.us_aqi,
      pm2_5: current.pm2_5 ?? null,
      pm10: current.pm10 ?? null,
    };
  } catch (err) {
    console.error("Air quality lookup failed:", err);
    return null;
  }
}

/**
 * Historical average high/low for this same calendar date over the past
 * ~10 years, using Open-Meteo's free Historical Weather (archive) API.
 * One request spans the whole 10-year window and the matching calendar
 * day is filtered out — far cheaper than one request per year.
 *
 * The diff from today's forecast is computed later in loadWeatherFor so
 * this fetch can run in parallel with the forecast instead of after it.
 */
async function fetchClimateBaseline(location: GeocodeSuggestion, signal?: AbortSignal): Promise<ClimateBaseline | null> {
  // «امروز» باید به وقت همان شهر حساب شود، نه UTC مرورگر
  const today = todayInZone(location.timezone);
  const monthDay = today.slice(5); // "MM-DD"
  const cacheKey = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)},${monthDay}`;

  const cached = climateCache.get(cacheKey);
  if (cached !== undefined) return cached;
  // شکست اخیر → بدون درخواست جدید، فعلاً بدون مقایسه برگرد
  if (climateFailCache.get(cacheKey) !== undefined) return null;

  try {
    const startDate = yearsBefore(today, CLIMATE_YEARS_BACK);
    const endDate = addDays(today, -1); // archive API doesn't include today

    const url = new URL(ARCHIVE_URL);
    url.searchParams.set("latitude", String(location.latitude));
    url.searchParams.set("longitude", String(location.longitude));
    url.searchParams.set("start_date", startDate);
    url.searchParams.set("end_date", endDate);
    url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min");
    url.searchParams.set("timezone", location.timezone);

    const response = await fetchWithTimeout(url, signal);
    if (!response.ok) {
      climateFailCache.set(cacheKey, null);
      return null;
    }

    const data = (await response.json()) as OpenMeteoArchiveResponse;
    const daily = data.daily;
    if (!daily) {
      climateFailCache.set(cacheKey, null);
      return null;
    }

    const maxes: number[] = [];
    const mins: number[] = [];
    daily.time.forEach((date, i) => {
      if (!date.endsWith(monthDay)) return;
      const max = daily.temperature_2m_max[i];
      const min = daily.temperature_2m_min[i];
      if (max !== null && max !== undefined) maxes.push(max);
      if (min !== null && min !== undefined) mins.push(min);
    });

    if (maxes.length === 0) {
      // پاسخ سالم ولی بدون داده → واقعاً وجود ندارد؛ ۲۴ ساعت نگه دار
      climateCache.set(cacheKey, null);
      return null;
    }

    const avgMax = maxes.reduce((a, b) => a + b, 0) / maxes.length;
    const avgMin = mins.length > 0 ? mins.reduce((a, b) => a + b, 0) / mins.length : avgMax;

    const result: ClimateBaseline = {
      avgMax: Math.round(avgMax * 10) / 10,
      avgMin: Math.round(avgMin * 10) / 10,
      yearsUsed: maxes.length,
    };

    climateCache.set(cacheKey, result);
    return result;
  } catch (err) {
    if (signal?.aborted) return null; // لغو عمدی توسط جست‌وجوی جدید — شکست محسوب نمی‌شود
    console.error("Climate comparison lookup failed:", err);
    climateFailCache.set(cacheKey, null);
    return null;
  }
}

/**
 * «دید» در Open-Meteo متغیر hourly است و ممکن است در current نیاید؛
 * مقدار ساعتِ هم‌زمان با وضعیت فعلی را برمی‌داریم و در نبودِ آن،
 * اولین مقدار موجود را.
 */
function currentVisibility(raw: OpenMeteoForecastResponse): number {
  const values = raw.hourly.visibility ?? [];
  const hourKey = raw.current.time.slice(0, 13); // "YYYY-MM-DDTHH"
  const index = raw.hourly.time.findIndex((t) => t.slice(0, 13) === hourKey);
  const value = index >= 0 ? values[index] : values.find((v) => v != null);
  return value ?? 0;
}

export function buildCurrent(raw: OpenMeteoForecastResponse): CurrentWeather {
  const c = raw.current;
  return {
    temperature: c.temperature_2m,
    apparentTemperature: c.apparent_temperature,
    weatherCode: c.weather_code,
    isDay: c.is_day === 1,
    humidity: c.relative_humidity_2m,
    windSpeed: c.wind_speed_10m,
    windDirection: c.wind_direction_10m,
    pressure: c.pressure_msl,
    // Current UV is an instantaneous value; daily.uv_index_max belongs to the whole day.
    // اگر current.uv_index نیامد، به مقدار روزانه برمی‌گردیم تا صفرِ همیشگی نشان داده نشود
    uvIndex: c.uv_index ?? raw.daily.uv_index_max[0] ?? 0,
    visibility: c.visibility ?? currentVisibility(raw),
    time: c.time,
  };
}

function buildHourEntries(raw: OpenMeteoForecastResponse): HourlyEntry[] {
  return raw.hourly.time.map((time, i) => ({
    time,
    temperature: raw.hourly.temperature_2m[i],
    weatherCode: raw.hourly.weather_code[i],
    precipitationProbability: raw.hourly.precipitation_probability[i] ?? 0,
    precipitation: raw.hourly.precipitation[i] ?? 0,
    isDay: raw.hourly.is_day[i] === 1,
  }));
}

/** ۲۴ ساعت آینده؛ مقایسه با «الان» به وقت همان شهر انجام می‌شود */
export function buildHourly(raw: OpenMeteoForecastResponse, nowMs: number = Date.now()): HourlyEntry[] {
  const offset = raw.utc_offset_seconds ?? 0;
  return buildHourEntries(raw)
    .filter((entry) => (cityTimeMs(entry.time, offset) ?? 0) >= nowMs - 30 * 60 * 1000)
    .slice(0, 24);
}

/** همه ساعت‌های «امروز» شهر، از نیمه‌شب تا پایان روز (برای پنجره بارش) */
export function buildHourlyToday(raw: OpenMeteoForecastResponse): HourlyEntry[] {
  const today = raw.daily.time[0] ?? "";
  return buildHourEntries(raw).filter((entry) => entry.time.startsWith(today));
}

export function buildDaily(raw: OpenMeteoForecastResponse): DailyEntry[] {
  return raw.daily.time.map((date, i) => ({
    date,
    weatherCode: raw.daily.weather_code[i],
    temperatureMax: raw.daily.temperature_2m_max[i],
    temperatureMin: raw.daily.temperature_2m_min[i],
    precipitationProbability: raw.daily.precipitation_probability_max[i] ?? 0,
    precipitationSum: raw.daily.precipitation_sum[i] ?? 0,
    sunrise: raw.daily.sunrise[i],
    sunset: raw.daily.sunset[i],
    uvIndexMax: raw.daily.uv_index_max[i] ?? 0,
    windSpeedMax: raw.daily.wind_speed_10m_max[i] ?? 0,
  }));
}

function cacheKeyFor(location: GeocodeSuggestion): string {
  return `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
}

interface BatchLocationResult {
  current?: {
    temperature_2m: number;
    weather_code: number;
  };
}

async function loadWeatherFor(location: GeocodeSuggestion, signal?: AbortSignal, force = false): Promise<WeatherResponse> {
  const cacheKey = cacheKeyFor(location);
  const cached = force ? undefined : weatherCache.get(cacheKey);
  if (cached) return cached;

  try {
    // هر سه درخواست موازی‌اند تا تأخیر اولین نمایش به اندازه‌ی کندترین آن‌ها باشد
    const [raw, airQuality, baseline] = await Promise.all([
      fetchForecast(location, signal),
      fetchAirQuality(location, signal),
      fetchClimateBaseline(location, signal),
    ]);
    const daily = buildDaily(raw);
    const todayMax = daily[0]?.temperatureMax ?? raw.current.temperature_2m;
    const climateComparison: ClimateComparison | null = baseline
      ? { ...baseline, diffFromAvgMax: Math.round((todayMax - baseline.avgMax) * 10) / 10 }
      : null;

    const payload: WeatherResponse = {
      location: {
        name: location.name,
        region: location.admin1,
        country: location.country,
        timezone: location.timezone,
        latitude: location.latitude,
        longitude: location.longitude,
      },
      current: buildCurrent(raw),
      hourly: buildHourly(raw),
      hourlyToday: buildHourlyToday(raw),
      utcOffsetSeconds: raw.utc_offset_seconds ?? 0,
      daily,
      airQuality,
      climateComparison,
      fetchedAt: new Date().toISOString(),
    };

    weatherCache.set(cacheKey, payload);
    return payload;
  } catch (err) {
    console.error("Weather lookup failed:", err);
    throw new Error(ERROR_UPSTREAM, { cause: err });
  }
}

/** Weather for a city typed by name. Known provincial capitals skip geocoding entirely. */
export async function getWeatherByCity(cityName: string, signal?: AbortSignal, force = false): Promise<WeatherResponse> {
  const name = cityName.trim();
  const known = CITIES.find((c) => c.name === name);

  let location: GeocodeSuggestion | null;
  if (known) {
    location = {
      name: known.name,
      admin1: known.province,
      country: "ایران",
      latitude: known.lat,
      longitude: known.lon,
      timezone: "Asia/Tehran",
    };
  } else {
    try {
      location = await geocodeCity(name, signal);
    } catch (err) {
      if (err instanceof Error && err.message === ERROR_CITY_AMBIGUOUS) throw err;
      console.error("Geocoding failed:", err);
      throw new Error(ERROR_UPSTREAM, { cause: err });
    }
  }

  if (!location) throw new Error(ERROR_CITY_NOT_FOUND);
  return loadWeatherFor(location, signal, force);
}

/** Weather for a place picked from the autocomplete list (coordinates already known). */
export function getWeatherByLocation(location: GeocodeSuggestion, signal?: AbortSignal, force = false): Promise<WeatherResponse> {
  return loadWeatherFor({ ...location, timezone: location.timezone || "auto" }, signal, force);
}

export async function getSuggestions(query: string, signal?: AbortSignal): Promise<GeocodeSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const cacheKey = q.toLowerCase();
  const cached = suggestionsCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = new URL(GEOCODE_URL);
    url.searchParams.set("name", q);
    url.searchParams.set("count", "5");
    url.searchParams.set("language", "fa");
    url.searchParams.set("format", "json");

    const response = await fetchWithTimeout(url, signal);
    if (!response.ok) return [];

    const data = (await response.json()) as OpenMeteoGeocodeResponse;
    const suggestions: GeocodeSuggestion[] = (data.results ?? []).map((r) => ({
      name: r.name,
      admin1: r.admin1,
      country: r.country,
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone,
    }));
    suggestionsCache.set(cacheKey, suggestions);
    return suggestions;
  } catch {
    return [];
  }
}

/**
 * Open-Meteo accepts comma-separated latitude/longitude lists and returns
 * an array of per-location results — all 31 cities' current temperature in
 * a single request.
 */
export async function getHighlights(): Promise<HighlightsResponse | null> {
  const cached = highlightsCache.get("all");
  if (cached) return cached;

  try {
    const url = new URL(FORECAST_URL);
    url.searchParams.set("latitude", CITIES.map((c) => c.lat).join(","));
    url.searchParams.set("longitude", CITIES.map((c) => c.lon).join(","));
    url.searchParams.set("current", "temperature_2m,weather_code");
    url.searchParams.set("timezone", "auto");
    url.searchParams.set("forecast_days", "1");

    const response = await fetchWithTimeout(url);
    if (!response.ok) return null;

    const raw = await response.json();
    const results: BatchLocationResult[] = Array.isArray(raw) ? raw : [raw];

    let hottest: CityExtreme | null = null;
    let coldest: CityExtreme | null = null;
    const cities: CityExtreme[] = [];

    results.forEach((result, index) => {
      const city = CITIES[index];
      if (!city || !result.current) return;
      const candidate: CityExtreme = {
        name: city.name,
        temperature: result.current.temperature_2m,
        weatherCode: result.current.weather_code,
      };
      cities.push(candidate);
      if (!hottest || candidate.temperature > hottest.temperature) hottest = candidate;
      if (!coldest || candidate.temperature < coldest.temperature) coldest = candidate;
    });

    const payload: HighlightsResponse = { hottest, coldest, cities, updatedAt: new Date().toISOString() };
    highlightsCache.set("all", payload);
    return payload;
  } catch (err) {
    console.error("Highlights lookup failed:", err);
    return null;
  }
}
