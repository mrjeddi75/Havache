/**
 * زمان‌های Open-Meteo به وقت محلی همان شهر و بدون آفست برمی‌گردند
 * («2026-12-02T10:00»). برای مقایسه با «الان» باید آن‌ها را با افست همان شهر
 * به میلی‌ثانیه UTC تبدیل کنیم؛ وگرنه پنجره ۲۴ ساعته به تایم‌زون مرورگر وابسته
 * می‌شود و برای شهرهای دیگر جابه‌جا می‌شود.
 */
export function cityTimeMs(local: string, utcOffsetSeconds: number): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(local.trim());
  if (!match) return null;
  const [, year, month, day, hour = "00", minute = "00", second = "00"] = match;
  return (
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)) -
    utcOffsetSeconds * 1000
  );
}

/** تاریخ امروز در تایم‌زون یک شهر، به شکل YYYY-MM-DD */
export function todayInZone(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return new Date(now).toISOString().slice(0, 10);
  }
}

/** جابه‌جایی یک تاریخ YYYY-MM-DD به تعداد روز */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/** همان تاریخ، چند سال قبل (برای مقایسه با میانگین تاریخی) */
export function yearsBefore(isoDate: string, years: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const target = year - years;
  // ۲۹ فوریه در سال غیرکبیسه نباید به اول مارس سرریز شود؛
  // روز را به آخرین روزِ همان ماه در سال مقصد محدود می‌کنیم
  const lastDay = new Date(Date.UTC(target, month, 0)).getUTCDate();
  const date = new Date(Date.UTC(target, month - 1, Math.min(day, lastDay)));
  return date.toISOString().slice(0, 10);
}
