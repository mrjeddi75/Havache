/**
 * گروه‌بندی ساعت‌های بارانی امروز به «پنجره‌های» پیوسته.
 * خالص و بدون DOM تا قابل تست باشد.
 */

export interface RainHour {
  time: string;
  precipitation: number;
  precipitationProbability: number;
}

export interface RainWindow {
  start: string;
  end: string;
}

/** آستانه‌های «بارش» — هماهنگ با renderTodayRainWindow */
export const RAIN_HOUR_MIN_PRECIPITATION = 0.1;
export const RAIN_HOUR_MIN_PROBABILITY = 50;

function isWet(hour: RainHour): boolean {
  return hour.precipitation > RAIN_HOUR_MIN_PRECIPITATION || hour.precipitationProbability >= RAIN_HOUR_MIN_PROBABILITY;
}

/** آیا `next` ساعتِ بعدیِ `prev` است؟ (رشته‌های ساعتی مثل «2026-12-02T10:00») */
function isNextHour(prev: string, next: string): boolean {
  return Date.parse(next) - Date.parse(prev) === 60 * 60 * 1000;
}

/**
 * ساعت‌های بارانی را به بازه‌های پیوسته تبدیل می‌کند؛
 * مثال: بارش در ۲ و ۳ و ۸ → [{start: ۲, end: ۳}, {start: ۸, end: ۸}]
 */
export function groupRainWindows(hours: RainHour[]): RainWindow[] {
  const windows: RainWindow[] = [];
  for (const hour of hours) {
    if (!isWet(hour)) continue;
    const last = windows[windows.length - 1];
    if (last && isNextHour(last.end, hour.time)) {
      last.end = hour.time;
    } else {
      windows.push({ start: hour.time, end: hour.time });
    }
  }
  return windows;
}
