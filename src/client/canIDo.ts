import type { Category } from "./weatherCodes.js";

export type Level = "good" | "warn" | "bad";

export interface Activity {
  icon: string;
  title: string;
  level: Level;
  verdict: string;
  reason: string;
}

export interface ActivityInput {
  temperature: number;
  humidity: number;
  windSpeed: number;
  uvIndex: number;
  category: Category;
  precipToday: number; // max precipitation probability today, %
  precipTomorrow: number;
  aqi: number | null;
}

/**
 * Simple, transparent rules that turn today's numbers into quick
 * yes / careful / no answers for everyday questions.
 */
export function evaluateActivities(i: ActivityInput): Activity[] {
  const wetNow = i.category === "rain" || i.category === "storm" || i.category === "snow";
  const t = Math.round(i.temperature);
  const h = Math.round(i.humidity);
  const w = Math.round(i.windSpeed);

  const laundry = (): Activity => {
    const base = { icon: "👕", title: "رخت بیرون خشک می‌شه؟" };
    if (wetNow || i.precipToday >= 50) return { ...base, level: "bad", verdict: "نه", reason: "احتمال بارش امروز بالاست" };
    if (t < 3) return { ...base, level: "bad", verdict: "نه", reason: "هوا یخبندانه" };
    if (h > 85) return { ...base, level: "bad", verdict: "نه", reason: `رطوبت خیلی بالاست (${h}٪)` };
    if (i.precipToday >= 30) return { ...base, level: "warn", verdict: "با احتیاط", reason: `احتمال بارش ${i.precipToday}٪` };
    if (i.aqi !== null && i.aqi > 150) return { ...base, level: "warn", verdict: "با احتیاط", reason: "هوا آلوده یا پرگرد و غباره" };
    if (h > 65) return { ...base, level: "warn", verdict: "دیر خشک می‌شه", reason: `رطوبت ${h}٪` };
    if (t < 8) return { ...base, level: "warn", verdict: "دیر خشک می‌شه", reason: `هوا سرده (${t}°)` };
    return { ...base, level: "good", verdict: "بله", reason: `بارشی نیست و رطوبت ${h}٪ ـه` };
  };

  const carWash = (): Activity => {
    const base = { icon: "🚗", title: "ماشین رو بشورم؟" };
    if (wetNow || i.precipToday >= 50 || i.precipTomorrow >= 50)
      return { ...base, level: "bad", verdict: "نه", reason: "تا فردا بارش محتمله" };
    if (i.precipToday >= 30 || i.precipTomorrow >= 30)
      return { ...base, level: "warn", verdict: "شاید", reason: "کمی احتمال بارش هست" };
    if (w >= 35) return { ...base, level: "warn", verdict: "شاید", reason: "باد شدیده و زود کثیف می‌شه" };
    if (i.aqi !== null && i.aqi > 150) return { ...base, level: "warn", verdict: "شاید", reason: "هوا آلوده‌ست" };
    return { ...base, level: "good", verdict: "بله", reason: "تا فردا بارشی نیست" };
  };

  const exercise = (): Activity => {
    const base = { icon: "🏃", title: "ورزش بیرون؟" };
    if (wetNow) return { ...base, level: "bad", verdict: "نه", reason: "الان بارش داریم" };
    if (t < 0) return { ...base, level: "bad", verdict: "نه", reason: `هوا زیر صفره (${t}°)` };
    if (t > 36) return { ...base, level: "bad", verdict: "نه", reason: `هوا خیلی گرمه (${t}°)` };
    if (i.aqi !== null && i.aqi > 150) return { ...base, level: "bad", verdict: "نه", reason: "هوا ناسالمه" };
    if (w >= 50) return { ...base, level: "bad", verdict: "نه", reason: `باد خیلی شدیده (${w})` };
    if (i.aqi !== null && i.aqi > 100) return { ...base, level: "warn", verdict: "با احتیاط", reason: "هوا برای گروه‌های حساس ناسالمه" };
    if (t < 8) return { ...base, level: "warn", verdict: "گرم بپوش", reason: `هوا سرده (${t}°)` };
    if (t > 30) return { ...base, level: "warn", verdict: "با احتیاط", reason: `هوا گرمه (${t}°)، آب بنوش` };
    if (w >= 35) return { ...base, level: "warn", verdict: "با احتیاط", reason: `باد ${w} کیلومتر/ساعت` };
    if (i.precipToday >= 30) return { ...base, level: "warn", verdict: "با احتیاط", reason: `احتمال بارش ${i.precipToday}٪` };
    return { ...base, level: "good", verdict: "بله", reason: `هوا ${t}° و ملایمه` };
  };

  const picnic = (): Activity => {
    const base = { icon: "🧺", title: "پیک‌نیک؟" };
    if (wetNow || i.precipToday >= 40) return { ...base, level: "bad", verdict: "نه", reason: "بارش محتمله" };
    if (t < 10 || t > 36) return { ...base, level: "bad", verdict: "نه", reason: `دما مناسب نیست (${t}°)` };
    if (w >= 40) return { ...base, level: "bad", verdict: "نه", reason: "باد خیلی شدیده" };
    if (i.aqi !== null && i.aqi > 150) return { ...base, level: "bad", verdict: "نه", reason: "هوا ناسالمه" };
    if (t < 16 || t > 32) return { ...base, level: "warn", verdict: "با احتیاط", reason: `دما ${t}° ـه` };
    if (i.precipToday >= 20 || w >= 25) return { ...base, level: "warn", verdict: "با احتیاط", reason: w >= 25 ? "کمی بادیه" : "کمی احتمال بارش" };
    return { ...base, level: "good", verdict: "بله", reason: `هوا ${t}° و آرومه` };
  };

  const sunscreen = (): Activity => {
    const base = { icon: "🧴", title: "کرم ضدآفتاب؟" };
    const uv = i.uvIndex.toFixed(1);
    if (i.uvIndex >= 8) return { ...base, level: "bad", verdict: "حتماً", reason: `شاخص فرابنفش ${uv} (خیلی زیاد)` };
    if (i.uvIndex >= 6) return { ...base, level: "warn", verdict: "لازمه", reason: `شاخص فرابنفش ${uv}` };
    if (i.uvIndex >= 3) return { ...base, level: "warn", verdict: "بهتره بزنی", reason: `شاخص فرابنفش ${uv}` };
    return { ...base, level: "good", verdict: "لازم نیست", reason: `شاخص فرابنفش ${uv} (کم)` };
  };

  const umbrella = (): Activity => {
    const base = { icon: "☔", title: "چتر ببرم؟" };
    if (i.category === "snow") return { ...base, level: "warn", verdict: "کلاه و گرم", reason: "برف می‌بارد" };
    if (wetNow || i.precipToday >= 50) return { ...base, level: "warn", verdict: "ببر", reason: `احتمال بارش ${i.precipToday}٪` };
    if (i.precipToday >= 30) return { ...base, level: "warn", verdict: "شاید لازم شه", reason: `احتمال بارش ${i.precipToday}٪` };
    return { ...base, level: "good", verdict: "لازم نیست", reason: `احتمال بارش ${i.precipToday}٪` };
  };

  return [umbrella(), laundry(), carWash(), exercise(), picnic(), sunscreen()];
}
