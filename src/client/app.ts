import { describeWeatherCode, windDirectionLabel, conditionTip, type Category } from "./weatherCodes.js";
import { weatherIcon, windBadgeSvg } from "./icons.js";
import { cityIconSvg } from "./cityIcons.js";
import { CITIES } from "../shared/cities.js";
import { initTheme, toggleTheme } from "./theme.js";
import { classifyAqi } from "./aqi.js";
import { mascotSvg } from "./mascot.js";
import { heatColor, readableTextOn } from "./heatColor.js";
import { watchPersianDigits } from "./faDigits.js";
import { windCompassSvg } from "./windCompass.js";
import { pruneExpiredCache } from "./cache.js";
import { isFavorite, loadFavorites, loadLastLocation, MAX_FAVORITES, removeFavorite, saveLastLocation, toggleFavorite } from "./favorites.js";
import { evaluateActivities } from "./canIDo.js";
import { computeEnergyNeed } from "./energy.js";
import { renderShareCard, shareOrDownload } from "./shareImage.js";
import { ERROR_CITY_AMBIGUOUS, getHighlights, getSuggestions, getWeatherByCity, getWeatherByLocation } from "./api.js";
import { todayInZone } from "./time.js";
import { groupRainWindows } from "./rainWindows.js";
import { sortedHeatmapCities } from "./heatmap.js";
import type {
  AirQuality,
  ClimateComparison,
  CityExtreme,
  DailyEntry,
  GeocodeSuggestion,
  HourlyEntry,
  WeatherResponse,
} from "./types.js";

const DEFAULT_CITY = "تبریز";
const WINDY_THRESHOLD_KMH = 35;
const FROST_THRESHOLD_C = 0;
const OUTLOOK_MIN_PROBABILITY = 10;
const SUGGESTIONS_DEBOUNCE_MS = 250;
const SUGGESTIONS_MIN_LENGTH = 2;
/** هماهنگ با TTL کش آب‌وهوا؛ تبِ فعال هر ۱۰ دقیقه بی‌صدا تازه می‌شود */
const AUTO_REFRESH_MS = 10 * 60 * 1000;

const els = {
  form: document.getElementById("search-form") as HTMLFormElement,
  input: document.getElementById("city-input") as HTMLInputElement,
  searchField: document.querySelector(".search__field") as HTMLElement,
  suggestions: document.getElementById("search-suggestions") as HTMLUListElement,
  status: document.getElementById("search-status") as HTMLParagraphElement,
  themeToggle: document.getElementById("theme-toggle") as HTMLButtonElement,
  installButton: document.getElementById("install-button") as HTMLButtonElement,
  toast: document.getElementById("toast") as HTMLElement,

  quickCities: document.getElementById("quick-cities") as HTMLElement,
  quickCitiesToggle: document.getElementById("quick-cities-toggle") as HTMLButtonElement,

  stateLoading: document.getElementById("state-loading") as HTMLElement,
  stateError: document.getElementById("state-error") as HTMLElement,
  errorMessage: document.getElementById("error-message") as HTMLElement,
  retryButton: document.getElementById("retry-button") as HTMLButtonElement,
  weatherContent: document.getElementById("weather-content") as HTMLElement,

  hero: document.getElementById("hero") as HTMLElement,
  heroIcon: document.getElementById("hero-icon") as HTMLElement,
  heroTemp: document.getElementById("hero-temp") as HTMLElement,
  heroCondition: document.getElementById("hero-condition") as HTMLElement,
  heroLocation: document.getElementById("hero-location") as HTMLElement,
  heroFav: document.getElementById("hero-fav") as HTMLButtonElement,
  heroShare: document.getElementById("hero-share") as HTMLButtonElement,
  favorites: document.getElementById("favorites") as HTMLElement,
  favoritesList: document.getElementById("favorites-list") as HTMLElement,
  canDoList: document.getElementById("can-do-list") as HTMLUListElement,
  energyNeed: document.getElementById("energy-need") as HTMLElement,
  heroFeelsLike: document.getElementById("hero-feels-like") as HTMLElement,
  heroUpdated: document.getElementById("hero-updated") as HTMLElement,
  heroRefresh: document.getElementById("hero-refresh") as HTMLButtonElement,
  heroTip: document.getElementById("hero-tip") as HTMLElement,
  heroMascot: document.getElementById("hero-mascot") as HTMLElement,
  heroOutlookIcon: document.getElementById("hero-outlook-icon") as HTMLElement,
  heroOutlookText: document.getElementById("hero-outlook-text") as HTMLElement,
  heroDaylength: document.getElementById("hero-daylength") as HTMLElement,

  aqiCard: document.getElementById("aqi-card") as HTMLElement,
  aqiCategory: document.getElementById("aqi-category") as HTMLElement,
  aqiNumber: document.getElementById("aqi-number") as HTMLElement,

  climateCard: document.getElementById("climate-card") as HTMLElement,
  climateText: document.getElementById("climate-text") as HTMLElement,

  bestDayCallout: document.getElementById("best-day-callout") as HTMLElement,
  weeklyPrecip: document.getElementById("weekly-precip") as HTMLElement,

  detailHumidity: document.getElementById("detail-humidity") as HTMLElement,
  detailWind: document.getElementById("detail-wind") as HTMLElement,
  detailHumidityHint: document.getElementById("detail-humidity-hint") as HTMLElement,
  detailWindHint: document.getElementById("detail-wind-hint") as HTMLElement,
  humidityWater: document.getElementById("humidity-water") as unknown as SVGGElement,
  windVisual: document.getElementById("wind-visual") as HTMLElement,
  detailWindDirection: document.getElementById("detail-wind-direction") as HTMLElement,
  detailWindCompass: document.getElementById("detail-wind-compass") as HTMLElement,
  detailPressure: document.getElementById("detail-pressure") as HTMLElement,
  detailUv: document.getElementById("detail-uv") as HTMLElement,
  detailVisibility: document.getElementById("detail-visibility") as HTMLElement,
  detailSunrise: document.getElementById("detail-sunrise") as HTMLElement,
  detailSunset: document.getElementById("detail-sunset") as HTMLElement,

  hourlyList: document.getElementById("hourly-list") as HTMLUListElement,
  hourlyChartCaption: document.getElementById("hourly-chart-caption") as HTMLElement,
  todayRainWindow: document.getElementById("today-rain-window") as HTMLElement,

  dailyList: document.getElementById("daily-list") as HTMLUListElement,
  dailyChartCaption: document.getElementById("daily-chart-caption") as HTMLElement,

  extremes: document.getElementById("extremes") as HTMLElement,
  extremeHotCity: document.getElementById("extreme-hot-city") as HTMLElement,
  extremeHotTemp: document.getElementById("extreme-hot-temp") as HTMLElement,
  extremeColdCity: document.getElementById("extreme-cold-city") as HTMLElement,
  extremeColdTemp: document.getElementById("extreme-cold-temp") as HTMLElement,
  heatmap: document.getElementById("heatmap") as HTMLElement,
  heatmapAnalysis: document.getElementById("heatmap-analysis") as HTMLElement,
};

const HERO_CATEGORY_CLASSES = ["hero--sunny", "hero--cloudy", "hero--fog", "hero--rain", "hero--snow", "hero--storm"];
const AQI_CLASSES = [
  "aqi-card--good",
  "aqi-card--moderate",
  "aqi-card--sensitive",
  "aqi-card--unhealthy",
  "aqi-card--very-unhealthy",
  "aqi-card--hazardous",
];
const CLIMATE_CLASSES = ["climate-card--warmer", "climate-card--cooler", "climate-card--normal"];
const BEST_DAY_IDEAL_TEMP = 24;

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/**
 * Remote strings (geocoding suggestions) must never reach innerHTML
 * unescaped — place names are free-form data that could contain markup.
 */
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

function showState(state: "loading" | "error" | "content"): void {
  els.stateLoading.classList.toggle("state-panel--hidden", state !== "loading");
  els.stateError.classList.toggle("state-panel--hidden", state !== "error");
  els.weatherContent.classList.toggle("state-panel--hidden", state !== "content");
}

let toastTimer: number | undefined;

/** پیام کوتاه موقت (برای اعمالی مثل پر شدن شهرهای من یا نصب اپ) */
function showToast(message: string): void {
  els.toast.textContent = message;
  els.toast.classList.add("toast--visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => els.toast.classList.remove("toast--visible"), 3500);
}

/** برچسب دکمه‌ی تم باید بگوید کلیک بعدی چه می‌کند */
function updateThemeToggleLabel(): void {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  els.themeToggle.setAttribute("aria-label", dark ? "تغییر به حالت روز" : "تغییر به حالت شب");
}

function formatTime(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * نمایش یک لحظه‌ی UTC به وقت محلی شهر: لحظه را به اندازه‌ی افست شهر
 * جابه‌جا می‌کنیم و در تایم‌زون UTC قالب‌بندی می‌کنیم تا ساعتِ دیواریِ
 * شهر به‌دست آید — نه ساعت مرورگر.
 */
function formatInstantCityTime(isoInstant: string, utcOffsetSeconds: number): string {
  const shifted = new Date(new Date(isoInstant).getTime() + utcOffsetSeconds * 1000);
  return shifted.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

function formatWeekday(isoDate: string): string {
  // «2026-12-02» را ظهر محلی پارس می‌کنیم تا در تایم‌زون‌های غرب UTC یک روز عقب نیفتد
  const date = new Date(`${isoDate}T12:00:00`);
  return date.toLocaleDateString("fa-IR", { weekday: "long" });
}

function setHeroCategory(category: Category): void {
  els.hero.classList.remove(...HERO_CATEGORY_CLASSES);
  els.hero.classList.add(`hero--${category}`);
}

function renderOutlook(daily: DailyEntry[]): void {
  // Scan tomorrow through the end of the forecast for the first day with
  // meaningful precipitation, rather than only checking a single fixed day.
  const upcoming = daily.slice(1);
  const rainyDay = upcoming.find((entry) => entry.precipitationProbability >= OUTLOOK_MIN_PROBABILITY);

  if (!rainyDay) {
    els.heroOutlookIcon.innerHTML = weatherIcon("clear");
    els.heroOutlookText.textContent = "تا یک هفته آینده بارشی پیش‌بینی نمی‌شود.";
    return;
  }

  const info = describeWeatherCode(rainyDay.weatherCode);
  const weekday = formatWeekday(rainyDay.date);
  const prob = rainyDay.precipitationProbability;
  const precipWord =
    info.category === "snow" ? "برف" : info.category === "rain" || info.category === "storm" ? "باران" : "بارش";

  els.heroOutlookIcon.innerHTML = weatherIcon(info.icon);
  els.heroOutlookText.textContent = `${weekday}: احتمال ${precipWord} (${prob}٪)`;
}

function renderAqi(airQuality: AirQuality | null): void {
  if (!airQuality || airQuality.usAqi === null) {
    els.aqiCard.classList.add("aqi-card--hidden");
    return;
  }

  els.aqiCard.classList.remove("aqi-card--hidden");
  els.aqiCard.classList.remove(...AQI_CLASSES);

  const { label, className } = classifyAqi(airQuality.usAqi);
  els.aqiCard.classList.add(className);
  els.aqiCategory.textContent = label;
  els.aqiNumber.textContent = String(Math.round(airQuality.usAqi));
}

function renderTempSummaries(hourly: HourlyEntry[], daily: DailyEntry[]): void {
  if (hourly.length > 0) {
    const temps = hourly.map((h) => h.temperature);
    const hottestIdx = temps.indexOf(Math.max(...temps));
    const coldestIdx = temps.indexOf(Math.min(...temps));
    els.hourlyChartCaption.textContent =
      `گرم‌ترین ساعت: ${formatTime(hourly[hottestIdx].time)} (${Math.round(temps[hottestIdx])}°) ` +
      `· سردترین ساعت: ${formatTime(hourly[coldestIdx].time)} (${Math.round(temps[coldestIdx])}°)`;
  }

  if (daily.length > 0) {
    const maxTemps = daily.map((d) => d.temperatureMax);
    const minTemps = daily.map((d) => d.temperatureMin);
    const hottestDayIdx = maxTemps.indexOf(Math.max(...maxTemps));
    const coldestDayIdx = minTemps.indexOf(Math.min(...minTemps));
    els.dailyChartCaption.textContent =
      `گرم‌ترین روز: ${formatWeekday(daily[hottestDayIdx].date)} (${Math.round(maxTemps[hottestDayIdx])}°) ` +
      `· سردترین شب: ${formatWeekday(daily[coldestDayIdx].date)} (${Math.round(minTemps[coldestDayIdx])}°)`;
  }
}

function renderHero(data: WeatherResponse): void {
  const { current, location } = data;
  const info = describeWeatherCode(current.weatherCode);

  setHeroCategory(info.category);
  els.heroIcon.innerHTML = weatherIcon(info.icon);
  els.heroTemp.textContent = `${Math.round(current.temperature)}°`;
  els.heroCondition.textContent = info.label;

  const locationParts = [location.name, location.region, location.country].filter(Boolean);
  els.heroLocation.textContent = locationParts.join("، ");

  els.heroFeelsLike.textContent = `${Math.round(current.apparentTemperature)}°`;
  els.heroUpdated.textContent = `${formatInstantCityTime(data.fetchedAt, data.utcOffsetSeconds)} (به وقت شهر)`;

  els.heroTip.textContent = conditionTip({
    category: info.category,
    temperature: current.temperature,
    windSpeed: current.windSpeed,
  });

  els.heroMascot.innerHTML = mascotSvg(info.category);

  renderOutlook(data.daily);
  renderDayLength(data.daily);
}

/** Day length today vs. tomorrow — a small "getting longer/shorter" note using only sunrise/sunset already in hand. */
function renderDayLength(daily: DailyEntry[]): void {
  const today = daily[0];
  const tomorrow = daily[1];
  if (!today) {
    els.heroDaylength.textContent = "";
    return;
  }

  const lengthMinutes = (sunrise: string, sunset: string) =>
    Math.round((new Date(sunset).getTime() - new Date(sunrise).getTime()) / 60000);

  const todayLength = lengthMinutes(today.sunrise, today.sunset);
  const hours = Math.floor(todayLength / 60);
  const minutes = todayLength % 60;
  let text = `طول روز امروز: ${hours} ساعت و ${minutes} دقیقه`;

  if (tomorrow) {
    const tomorrowLength = lengthMinutes(tomorrow.sunrise, tomorrow.sunset);
    const diff = tomorrowLength - todayLength;
    if (diff > 0) text += ` (در حال بلندتر شدن، ${diff} دقیقه در روز)`;
    else if (diff < 0) text += ` (در حال کوتاه‌تر شدن، ${Math.abs(diff)} دقیقه در روز)`;
  }

  els.heroDaylength.textContent = text;
}

function renderClimateComparison(comparison: ClimateComparison | null): void {
  if (!comparison) {
    els.climateCard.classList.add("state-panel--hidden");
    return;
  }

  els.climateCard.classList.remove("state-panel--hidden");
  els.climateCard.classList.remove(...CLIMATE_CLASSES);

  const diff = comparison.diffFromAvgMax;
  if (Math.abs(diff) < 1) {
    els.climateCard.classList.add("climate-card--normal");
    els.climateText.textContent = `نزدیک به میانگین معمول (میانگین: ${comparison.avgMax}°)`;
  } else if (diff > 0) {
    els.climateCard.classList.add("climate-card--warmer");
    els.climateText.textContent = `${diff.toFixed(1)}° گرم‌تر از معمول (میانگین: ${comparison.avgMax}°)`;
  } else {
    els.climateCard.classList.add("climate-card--cooler");
    els.climateText.textContent = `${Math.abs(diff).toFixed(1)}° خنک‌تر از معمول (میانگین: ${comparison.avgMax}°)`;
  }
}

/** Simple comfort score across the week: mild temperature, low rain chance, low wind. */
function renderBestDay(daily: DailyEntry[]): void {
  if (daily.length === 0) {
    els.bestDayCallout.textContent = "";
    return;
  }

  let bestIndex = 0;
  let bestScore = -Infinity;

  daily.forEach((entry, i) => {
    const tempPenalty = Math.abs(entry.temperatureMax - BEST_DAY_IDEAL_TEMP);
    const score = -tempPenalty - entry.precipitationProbability * 0.3 - entry.windSpeedMax * 0.15;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  });

  const best = daily[bestIndex];
  els.bestDayCallout.textContent =
    `☀️ بهترین روز این هفته برای بیرون رفتن: ${formatWeekday(best.date)} ` +
    `(${Math.round(best.temperatureMax)}°، احتمال بارش ${best.precipitationProbability}٪)`;
}

function humidityLabel(humidity: number): string {
  if (humidity < 30) return "هوای خشک";
  if (humidity < 60) return "رطوبت مطبوع";
  if (humidity < 80) return "هوای مرطوب";
  return "خیلی مرطوب";
}

function windLabel(speedKmh: number): string {
  if (speedKmh < 6) return "هوای آرام";
  if (speedKmh < 20) return "نسیم ملایم";
  if (speedKmh < 40) return "باد متوسط";
  if (speedKmh < 60) return "باد شدید";
  return "باد بسیار شدید";
}

function renderDetails(data: WeatherResponse): void {
  const { current, daily } = data;
  const today = daily[0];

  els.detailHumidity.textContent = `${current.humidity}٪`;
  els.detailHumidityHint.textContent = humidityLabel(current.humidity);
  // Droplet spans y=3..46 in its viewBox; lift the water surface to the humidity level.
  const waterTop = 46 - (Math.min(100, Math.max(0, current.humidity)) / 100) * 43;
  els.humidityWater.style.transform = `translateY(${waterTop.toFixed(1)}px)`;
  els.detailWind.textContent = `${Math.round(current.windSpeed)} کیلومتر/ساعت`;
  els.detailWindHint.textContent = windLabel(current.windSpeed);
  // Faster wind => faster streaks (calm ≈ 3.2s per loop, storm ≈ 0.5s).
  const windDuration = Math.min(3.2, Math.max(0.5, 3.2 - current.windSpeed * 0.045));
  els.windVisual.style.setProperty("--wind-dur", `${windDuration.toFixed(2)}s`);
  els.detailWindDirection.textContent = windDirectionLabel(current.windDirection);
  els.detailWindCompass.innerHTML = windCompassSvg(current.windDirection);
  els.detailPressure.textContent = `${Math.round(current.pressure)} هکتوپاسکال`;
  els.detailUv.textContent = current.uvIndex.toFixed(1);
  els.detailVisibility.textContent = current.visibility
    ? `${Math.round(current.visibility / 1000)} کیلومتر`
    : "نامشخص";

  if (today) {
    els.detailSunrise.textContent = formatTime(today.sunrise);
    els.detailSunset.textContent = formatTime(today.sunset);
  }
}

function renderWeeklyPrecip(daily: DailyEntry[]): void {
  if (daily.length === 0) {
    els.weeklyPrecip.textContent = "";
    return;
  }
  const total = daily.reduce((sum, d) => sum + d.precipitationSum, 0);
  if (total < 0.1) {
    els.weeklyPrecip.textContent = "🌤 بارشی برای این هفته پیش‌بینی نمی‌شود.";
    return;
  }
  els.weeklyPrecip.textContent = `🌧 بارش تخمینی این هفته: ${total.toFixed(1)} میلی‌متر`;
}

/**
 * پنجره‌های بارش امروز (ساعت‌های پیوسته‌ی بارانی، گروه‌بندی‌شده).
 * از فهرست کامل ساعت‌های امروز استفاده می‌کند (نه لیست بریده‌شده «از الان»)،
 * وگرنه پنجره‌ای که از صبح شروع شده ناقص یا خالی می‌شد.
 */
function renderTodayRainWindow(todayHours: HourlyEntry[]): void {
  const windows = groupRainWindows(todayHours);

  if (windows.length === 0) {
    els.todayRainWindow.textContent = "";
    return;
  }

  const parts = windows.map((w) =>
    w.start === w.end ? `حدود ${formatTime(w.start)}` : `از ${formatTime(w.start)} تا ${formatTime(w.end)}`
  );
  els.todayRainWindow.textContent = `☔ بارش امروز: ${parts.join(" و ")}`;
}

function renderHourly(hourly: HourlyEntry[]): void {
  els.hourlyList.innerHTML = "";
  if (hourly.length === 0) return;

  const temps = hourly.map((h) => h.temperature);
  const minTemp = Math.min(...temps);
  const maxTemp = Math.max(...temps);

  for (const entry of hourly) {
    const info = describeWeatherCode(entry.weatherCode);
    const barColor = heatColor(entry.temperature, minTemp, maxTemp);
    const li = document.createElement("li");
    li.className = `hour-row hour-row--${info.category}`;
    li.innerHTML = `
      <span class="heat-bar" style="background:${barColor}" aria-hidden="true"></span>
      <span class="hour-row__time">${formatTime(entry.time)}</span>
      <span class="hour-row__icon">${weatherIcon(info.icon)}</span>
      <span class="hour-row__condition">${info.label} · ${entry.precipitationProbability}٪ بارش</span>
      <span class="hour-row__temp">${Math.round(entry.temperature)}°</span>
    `;
    els.hourlyList.appendChild(li);
  }
}

function renderDaily(daily: DailyEntry[]): void {
  els.dailyList.innerHTML = "";
  if (daily.length === 0) return;

  const maxTemps = daily.map((d) => d.temperatureMax);
  const weekMin = Math.min(...maxTemps);
  const weekMax = Math.max(...maxTemps);

  for (const entry of daily) {
    const info = describeWeatherCode(entry.weatherCode);
    const isWindy = entry.windSpeedMax >= WINDY_THRESHOLD_KMH;
    const isFrost = entry.temperatureMin < FROST_THRESHOLD_C;
    const barColor = heatColor(entry.temperatureMax, weekMin, weekMax);

    const li = document.createElement("li");
    li.className = `daily-row daily-row--${info.category}`;
    li.innerHTML = `
      <span class="heat-bar" style="background:${barColor}" aria-hidden="true"></span>
      <span class="daily-row__day">${formatWeekday(entry.date)}</span>
      <span class="daily-row__icon">${weatherIcon(info.icon)}</span>
      <span class="daily-row__condition">
        ${info.label} · ${entry.precipitationProbability}٪ بارش
        ${
          isWindy
            ? `<span class="wind-badge" title="باد نسبتاً شدید">${windBadgeSvg()}<span>باد شدید</span></span>`
            : ""
        }
        ${isFrost ? `<span class="frost-badge" title="احتمال یخبندان">❄️<span>یخبندان</span></span>` : ""}
      </span>
      <span class="daily-row__temps">
        <span class="daily-row__temp-max">${Math.round(entry.temperatureMax)}°</span>
        <span class="daily-row__temp-min">${Math.round(entry.temperatureMin)}°</span>
      </span>
    `;
    els.dailyList.appendChild(li);
  }
}

let currentWeather: WeatherResponse | null = null;
let currentLocation: GeocodeSuggestion | null = null;

/**
 * In-flight weather request bookkeeping: starting a new fetch aborts the
 * previous one, and each response is tagged with a sequence number so a
 * slow (stale) response can never overwrite a newer one.
 */
let requestSeq = 0;
let activeRequest: AbortController | null = null;
/** آخرین درخواست، برای دکمه‌ی «تلاش مجدد» و برقراری دوباره‌ی اتصال */
let lastRetryAction: (() => Promise<void>) | null = null;

interface FetchOptions {
  /** بدون پنهان کردن محتوای فعلی — برای تازه‌سازی و به‌روزرسانی خودکار */
  silent?: boolean;
  /** رد شدن از کش و گرفتن مستقیم از API */
  force?: boolean;
}

function locationFromResponse(data: WeatherResponse): GeocodeSuggestion {
  const l = data.location;
  return {
    name: l.name,
    admin1: l.region,
    country: l.country,
    latitude: l.latitude,
    longitude: l.longitude,
    timezone: l.timezone,
  };
}

function updateFavoriteButton(): void {
  const active = currentLocation ? isFavorite(currentLocation) : false;
  const label = active ? "حذف از شهرهای من" : "افزودن به شهرهای من";
  els.heroFav.setAttribute("aria-pressed", String(active));
  els.heroFav.setAttribute("aria-label", label);
  els.heroFav.title = label;
}

function renderFavorites(): void {
  const favorites = loadFavorites();
  els.favorites.classList.toggle("state-panel--hidden", favorites.length === 0);
  els.favoritesList.innerHTML = "";

  favorites.forEach((fav, index) => {
    const chip = document.createElement("span");
    chip.className = "fav-chip";

    const go = document.createElement("button");
    go.type = "button";
    go.className = "fav-chip__go";
    go.dataset.index = String(index);
    go.textContent = fav.name;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "fav-chip__remove";
    remove.dataset.index = String(index);
    remove.setAttribute("aria-label", `حذف ${fav.name} از شهرهای من`);
    remove.textContent = "×";

    chip.append(go, remove);
    els.favoritesList.appendChild(chip);
  });
}

/** Quick yes / careful / no answers to everyday questions, from today's numbers. */
function renderCanDo(data: WeatherResponse): void {
  const info = describeWeatherCode(data.current.weatherCode);
  const activities = evaluateActivities({
    temperature: data.current.temperature,
    humidity: data.current.humidity,
    windSpeed: data.current.windSpeed,
    uvIndex: data.current.uvIndex,
    category: info.category,
    precipToday: data.daily[0]?.precipitationProbability ?? 0,
    precipTomorrow: data.daily[1]?.precipitationProbability ?? 0,
    aqi: data.airQuality?.usAqi ?? null,
  });

  els.canDoList.innerHTML = activities
    .map(
      (a) => `
      <li class="can-tile can-tile--${a.level}">
        <span class="can-tile__icon" aria-hidden="true">${a.icon}</span>
        <div class="can-tile__body">
          <span class="can-tile__title">${a.title}</span>
          <span class="can-tile__verdict">${a.verdict}</span>
          <span class="can-tile__reason">${a.reason}</span>
        </div>
      </li>`
    )
    .join("");
}

function renderEnergyNeed(daily: DailyEntry[]): void {
  if (daily.length === 0) {
    els.energyNeed.textContent = "";
    return;
  }
  const need = computeEnergyNeed(daily);
  const levelText = { none: "ندارد", low: "کم", medium: "متوسط", high: "زیاد" };
  const lines: string[] = [];

  if (need.heatingLevel !== "none") {
    lines.push(
      `🔥 نیاز به گرمایش این هفته: ${levelText[need.heatingLevel]} (${Math.round(need.heating)} درجه‌روز) · بیشترین در ${formatWeekday(daily[need.peakHeatingIndex].date)}`
    );
  }
  if (need.coolingLevel !== "none") {
    lines.push(
      `❄️ نیاز به سرمایش این هفته: ${levelText[need.coolingLevel]} (${Math.round(need.cooling)} درجه‌روز) · بیشترین در ${formatWeekday(daily[need.peakCoolingIndex].date)}`
    );
  }
  if (lines.length === 0) lines.push("🌡️ این هفته به گرمایش یا سرمایش خاصی نیاز نیست.");
  els.energyNeed.textContent = lines.join("\n");
}

function buildShareData(data: WeatherResponse) {
  const info = describeWeatherCode(data.current.weatherCode);
  const today = data.daily[0];
  // تاریخ کارت باید به وقت همان شهر باشد، نه مرورگر
  const cityToday = todayInZone(data.location.timezone);
  return {
    city: data.location.name,
    region: [data.location.region, data.location.country].filter(Boolean).join("، "),
    temperature: data.current.temperature,
    feelsLike: data.current.apparentTemperature,
    condition: info.label,
    icon: info.icon,
    category: info.category,
    max: today ? today.temperatureMax : null,
    min: today ? today.temperatureMin : null,
    humidity: data.current.humidity,
    wind: data.current.windSpeed,
    tip: conditionTip({ category: info.category, temperature: data.current.temperature, windSpeed: data.current.windSpeed }),
    dateText: new Date(`${cityToday}T12:00:00`).toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long" }),
  };
}

function renderWeather(data: WeatherResponse): void {
  currentWeather = data;
  currentLocation = locationFromResponse(data);
  const reportsLink = document.getElementById("hero-reports") as HTMLAnchorElement | null;
  const reportCity = CITIES.find((city) => city.name === data.location.name);
  if (reportsLink) {
    reportsLink.hidden = !reportCity;
    if (reportCity) {
      const currentYear = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", timeZone: "Asia/Tehran" }).format(new Date());
      reportsLink.href = `./reports.html?${new URLSearchParams({ city: reportCity.name, year: currentYear }).toString()}`;
      reportsLink.setAttribute("aria-label", `نمایش گزارش آب‌وهوای سال جاری ${reportCity.name}`);
    }
  }
  updateFavoriteButton();
  renderCanDo(data);
  renderEnergyNeed(data.daily);
  renderHero(data);
  renderAqi(data.airQuality);
  renderClimateComparison(data.climateComparison);
  renderDetails(data);
  renderHourly(data.hourly);
  renderDaily(data.daily);
  renderTempSummaries(data.hourly, data.daily);
  renderBestDay(data.daily);
  renderWeeklyPrecip(data.daily);
  renderTodayRainWindow(data.hourlyToday);
  showState("content");
}

function setActiveCityCard(city: string): void {
  const cards = els.quickCities.querySelectorAll<HTMLButtonElement>(".city-card__select");
  cards.forEach((card) => {
    card.setAttribute("aria-pressed", String(card.closest<HTMLElement>(".city-card")?.dataset.city === city));
  });
}

async function runWeatherFetch(
  load: (signal: AbortSignal) => Promise<WeatherResponse>,
  activeCityForCards: string,
  options: FetchOptions = {}
): Promise<void> {
  lastRetryAction = () => runWeatherFetch(load, activeCityForCards, options);
  activeRequest?.abort();
  const controller = new AbortController();
  activeRequest = controller;
  const requestId = ++requestSeq;

  if (!options.silent) {
    showState("loading");
    els.status.textContent = "در حال جست‌وجو…";
  }
  setActiveCityCard(activeCityForCards);

  try {
    const data = await load(controller.signal);
    if (requestId !== requestSeq) return; // superseded by a newer search
    renderWeather(data);
    if (currentLocation) saveLastLocation(currentLocation);
    els.status.textContent = `اطلاعات آب‌وهوای ${data.location.name} نمایش داده شد.`;
  } catch (err) {
    if (requestId !== requestSeq) return; // stale request — ignore its error
    const message =
      typeof navigator !== "undefined" && navigator.onLine === false
        ? "اتصال اینترنت قطع است. پس از برقراری اتصال، دوباره تلاش کنید."
        : err instanceof Error
          ? err.message
          : "خطای ناشناخته رخ داد.";
    els.status.textContent = message;
    if (options.silent) return; // محتوای قبلی حفظ می‌شود
    els.errorMessage.textContent = message;
    showState("error");
    if (err instanceof Error && err.message === ERROR_CITY_AMBIGUOUS) {
      // Reopen the chooser so the user can distinguish same-name cities.
      void fetchSuggestions(activeCityForCards);
    }
  }
}

function fetchWeather(city: string, options?: FetchOptions): Promise<void> {
  return runWeatherFetch((signal) => getWeatherByCity(city, signal, options?.force), city, options);
}

function fetchWeatherByLocation(loc: GeocodeSuggestion, options?: FetchOptions): Promise<void> {
  return runWeatherFetch((signal) => getWeatherByLocation(loc, signal, options?.force), loc.name, options);
}

function renderQuickCities(): void {
  els.quickCities.innerHTML = "";
  const currentYear = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric" }).format(new Date());
  for (const city of CITIES) {
    const card = document.createElement("article");
    card.className = "city-card";
    card.dataset.city = city.name;
    const reportUrl = `./reports.html?${new URLSearchParams({ city: city.name, year: currentYear }).toString()}`;
    card.innerHTML = `
      <button type="button" class="city-card__select" data-city="${city.name}" aria-pressed="${String(city.name === DEFAULT_CITY)}">
        <span class="city-card__icon">${cityIconSvg(city.icon)}</span>
        <span class="city-card__name">${city.name}</span>
      </button>
      <a class="city-card__report" href="${reportUrl}" aria-label="گزارش آب‌وهوای ${city.name} در سال ${currentYear}">
        <span aria-hidden="true">▥</span> گزارشات
      </a>
    `;
    els.quickCities.appendChild(card);
  }
}

function renderHeatmap(cities: CityExtreme[]): void {
  if (cities.length === 0) return;

  // طبق درخواست کاربر: از گرم‌ترین شهر تا سردترین شهر
  const sorted = sortedHeatmapCities(cities);
  const temps = sorted.map((c) => c.temperature);
  const min = Math.min(...temps);
  const max = Math.max(...temps);

  els.heatmap.innerHTML = sorted
    .map((city) => {
      const color = heatColor(city.temperature, min, max);
      const info = describeWeatherCode(city.weatherCode);
      return `
        <div class="heatmap__cell" role="listitem"
             style="background:${color};color:${readableTextOn(color)}"
             aria-label="${city.name}، ${Math.round(city.temperature)} درجه، ${info.label}">
          <span class="heatmap__cell-icon" aria-hidden="true">${weatherIcon(info.icon)}</span>
          <span class="heatmap__cell-name">${city.name}</span>
          <span class="heatmap__cell-temp">${Math.round(city.temperature)}°</span>
        </div>`;
    })
    .join("");

  const avgTemp = temps.reduce((a, b) => a + b, 0) / temps.length;
  let rainCount = 0;
  let snowCount = 0;
  for (const city of sorted) {
    const category = describeWeatherCode(city.weatherCode).category;
    if (category === "rain" || category === "storm") rainCount++;
    else if (category === "snow") snowCount++;
  }

  const parts = [`میانگین دمای ${cities.length} استان کشور: ${avgTemp.toFixed(1)}°`];
  if (rainCount > 0) parts.push(`${rainCount} استان بارش باران دارند`);
  if (snowCount > 0) parts.push(`${snowCount} استان بارش برف دارند`);
  if (rainCount === 0 && snowCount === 0) parts.push("در حال حاضر بارشی در کشور گزارش نشده است");

  els.heatmapAnalysis.textContent = parts.join(" · ");
}

async function loadHighlights(): Promise<void> {
  try {
    const data = await getHighlights();
    if (!data) return;

    if (data.hottest) {
      els.extremeHotCity.textContent = data.hottest.name;
      els.extremeHotTemp.textContent = `${Math.round(data.hottest.temperature)}°`;
    }
    if (data.coldest) {
      els.extremeColdCity.textContent = data.coldest.name;
      els.extremeColdTemp.textContent = `${Math.round(data.coldest.temperature)}°`;
    }
    if (data.cities?.length > 0) {
      renderHeatmap(data.cities);
    }
    if (data.hottest || data.coldest) {
      els.extremes.classList.remove("state-panel--hidden");
    }
  } catch {
    // Non-critical section; fail silently and leave it hidden.
  }
}

/* ---------- Autocomplete ---------- */

let suggestionsDebounceTimer: number | undefined;
let suggestionsRequest: AbortController | null = null;
let currentSuggestions: GeocodeSuggestion[] = [];
let activeSuggestionIndex = -1;

function closeSuggestions(): void {
  suggestionsRequest?.abort();
  suggestionsRequest = null;
  els.suggestions.classList.remove("search__suggestions--open");
  els.suggestions.innerHTML = "";
  currentSuggestions = [];
  activeSuggestionIndex = -1;
  els.input.setAttribute("aria-expanded", "false");
  els.input.removeAttribute("aria-activedescendant");
}

function updateActiveSuggestion(optionEls: HTMLLIElement[]): void {
  optionEls.forEach((el, i) => {
    const active = i === activeSuggestionIndex;
    el.classList.toggle("search__suggestion--active", active);
    el.setAttribute("aria-selected", String(active));
  });
  if (activeSuggestionIndex >= 0) {
    els.input.setAttribute("aria-activedescendant", `search-suggestion-${activeSuggestionIndex}`);
  } else {
    els.input.removeAttribute("aria-activedescendant");
  }
}

function renderSuggestions(items: GeocodeSuggestion[]): void {
  currentSuggestions = items;
  activeSuggestionIndex = -1;

  if (items.length === 0) {
    closeSuggestions();
    return;
  }

  els.suggestions.innerHTML = items
    .map((item, i) => {
      const region = escapeHtml([item.admin1, item.country].filter(Boolean).join("، "));
      return `
      <li class="search__suggestion" role="option" id="search-suggestion-${i}" aria-selected="false" data-index="${i}">
        <span>${escapeHtml(item.name)}</span>
        <span class="search__suggestion-region">${region}</span>
      </li>`;
    })
    .join("");
  els.suggestions.classList.add("search__suggestions--open");
  els.input.setAttribute("aria-expanded", "true");
  els.status.textContent = `${items.length} نتیجه پیشنهادی نمایش داده شد.`;
}

async function fetchSuggestions(query: string): Promise<void> {
  const requestedQuery = query.trim();
  if (requestedQuery.length < SUGGESTIONS_MIN_LENGTH) {
    closeSuggestions();
    return;
  }

  // Cancel the previous lookup and guard against responses arriving out of order.
  suggestionsRequest?.abort();
  const controller = new AbortController();
  suggestionsRequest = controller;

  try {
    const items = await getSuggestions(requestedQuery, controller.signal);
    if (controller.signal.aborted || els.input.value.trim() !== requestedQuery) return;
    renderSuggestions(items);
  } catch {
    // Aborted and transient failures are non-critical; never replace newer results.
  } finally {
    if (suggestionsRequest === controller) suggestionsRequest = null;
  }
}

function selectSuggestion(item: GeocodeSuggestion): void {
  els.input.value = item.name;
  closeSuggestions();
  fetchWeatherByLocation(item);
}

els.input.addEventListener("input", () => {
  window.clearTimeout(suggestionsDebounceTimer);
  closeSuggestions();
  const value = els.input.value;
  suggestionsDebounceTimer = window.setTimeout(() => fetchSuggestions(value), SUGGESTIONS_DEBOUNCE_MS);
});

els.input.addEventListener("keydown", (event) => {
  if (!els.suggestions.classList.contains("search__suggestions--open")) return;
  const optionEls = Array.from(els.suggestions.querySelectorAll<HTMLLIElement>(".search__suggestion"));

  if (event.key === "ArrowDown") {
    event.preventDefault();
    activeSuggestionIndex = Math.min(activeSuggestionIndex + 1, optionEls.length - 1);
    updateActiveSuggestion(optionEls);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    activeSuggestionIndex = Math.max(activeSuggestionIndex - 1, 0);
    updateActiveSuggestion(optionEls);
  } else if (event.key === "Enter") {
    if (activeSuggestionIndex >= 0 && currentSuggestions[activeSuggestionIndex]) {
      event.preventDefault();
      selectSuggestion(currentSuggestions[activeSuggestionIndex]);
    }
  } else if (event.key === "Escape") {
    closeSuggestions();
  }
});

els.suggestions.addEventListener("click", (event) => {
  const li = (event.target as HTMLElement).closest<HTMLLIElement>(".search__suggestion");
  if (!li) return;
  const index = Number(li.dataset.index);
  const item = currentSuggestions[index];
  if (item) selectSuggestion(item);
});

document.addEventListener("click", (event) => {
  if (!els.searchField.contains(event.target as Node)) {
    closeSuggestions();
  }
});

/* ---------- Wiring ---------- */

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  closeSuggestions();
  const value = els.input.value.trim();
  if (!value) {
    els.status.textContent = "لطفاً نام یک شهر را وارد کنید.";
    return;
  }
  fetchWeather(value);
});

els.themeToggle.addEventListener("click", () => {
  toggleTheme();
  updateThemeToggleLabel();
});

/** دکمه‌ی «تلاش مجدد» و بازگشت اتصال، آخرین درخواست را دوباره اجرا می‌کنند */
els.retryButton.addEventListener("click", () => {
  void lastRetryAction?.();
});

window.addEventListener("online", () => {
  const showingError = !els.stateError.classList.contains("state-panel--hidden");
  if (showingError && lastRetryAction) void lastRetryAction();
});

/** تازه‌سازی دستی — بدون پنهان کردن محتوای فعلی و با رد شدن از کش */
els.heroRefresh.addEventListener("click", () => {
  if (!currentLocation) return;
  els.status.textContent = "در حال به‌روزرسانی…";
  void fetchWeatherByLocation(currentLocation, { force: true, silent: true });
});

/** به‌روزرسانی خودکار هر ۱۰ دقیقه، فقط وقتی تب فعال است */
window.setInterval(() => {
  if (!document.hidden && currentLocation) {
    void fetchWeatherByLocation(currentLocation, { silent: true });
  }
}, AUTO_REFRESH_MS);

els.heroFav.addEventListener("click", () => {
  if (!currentLocation) return;
  const willOverflow = !isFavorite(currentLocation) && loadFavorites().length >= MAX_FAVORITES;
  toggleFavorite(currentLocation);
  if (willOverflow) showToast(`ظرفیت ${MAX_FAVORITES} شهر پر بود؛ قدیمی‌ترین شهر حذف شد.`);
  updateFavoriteButton();
  renderFavorites();
});

els.favoritesList.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-index]");
  if (!button) return;
  const favorite = loadFavorites()[Number(button.dataset.index)];
  if (!favorite) return;

  if (button.classList.contains("fav-chip__remove")) {
    removeFavorite(favorite);
    renderFavorites();
    updateFavoriteButton();
    return;
  }
  els.input.value = favorite.name;
  fetchWeatherByLocation(favorite);
});

els.heroShare.addEventListener("click", async () => {
  if (!currentWeather) return;
  els.heroShare.disabled = true;
  els.status.textContent = "در حال ساخت تصویر…";
  try {
    const blob = await renderShareCard(buildShareData(currentWeather));
    const result = await shareOrDownload(blob, `havache-${Date.now()}.png`, `آب‌وهوای ${currentWeather.location.name}`);
    els.status.textContent = result === "downloaded" ? "تصویر ذخیره شد." : "تصویر آماده‌ی اشتراک‌گذاری است.";
  } catch {
    els.status.textContent = "ساخت تصویر با خطا مواجه شد. دوباره تلاش کنید.";
  } finally {
    els.heroShare.disabled = false;
  }
});

els.quickCities.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>(".city-card__select");
  if (!target?.dataset.city) return;
  els.input.value = target.dataset.city;
  fetchWeather(target.dataset.city);
});

els.quickCitiesToggle.addEventListener("click", () => {
  const collapsed = els.quickCities.classList.toggle("quick-cities__grid--collapsed");
  els.quickCitiesToggle.setAttribute("aria-expanded", String(!collapsed));
  els.quickCitiesToggle.textContent = collapsed ? "نمایش همه شهرها" : "نمایش کمتر";
});

/* ---------- PWA: نصب روی دستگاه + سرویس‌ورکر آفلاین ---------- */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installPrompt: BeforeInstallPromptEvent | null = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as BeforeInstallPromptEvent;
  els.installButton.hidden = false;
});

els.installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  void installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  els.installButton.hidden = true;
  if (outcome === "accepted") showToast("هواچه نصب شد!");
});

window.addEventListener("appinstalled", () => {
  els.installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // سرویس‌ورکر اختیاری است؛ سایت بدون آن هم کار می‌کند
    });
  });
}

/* ---------- Init ---------- */

initTheme();
updateThemeToggleLabel();
watchPersianDigits(document.body);
pruneExpiredCache();
renderQuickCities();
renderFavorites();
const lastLocation = loadLastLocation();
if (lastLocation) {
  // Reopen the city the visitor looked at last time.
  els.input.value = lastLocation.name;
  fetchWeatherByLocation(lastLocation);
} else {
  els.input.value = DEFAULT_CITY;
  fetchWeather(DEFAULT_CITY);
}
loadHighlights();
