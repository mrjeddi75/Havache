import { describe, expect, it } from "vitest";
import {
  cumulativeRain,
  dominantWindDir,
  frostDates,
  isDryDay,
  isHeatDay,
  longestSpan,
  monthly,
  summarizeYear,
  windRoseBins,
  type DayRecord,
} from "../src/client/reportStats";

function day(date: string, overrides: Partial<DayRecord> = {}): DayRecord {
  return {
    date,
    month: Number(date.slice(5, 7)),
    tmean: null,
    tmax: null,
    tmin: null,
    precip: null,
    snow: null,
    windMax: null,
    gust: null,
    windDir: null,
    appMax: null,
    appMin: null,
    sunshine: null,
    daylight: null,
    code: null,
    ...overrides,
  };
}

describe("isDryDay / isHeatDay", () => {
  it("روز خشک یعنی بارش کمتر از ۱ میلی‌متر؛ روز نامشخص خشک حساب نمی‌شود", () => {
    expect(isDryDay(day("2025-01-01", { precip: 0.4 }))).toBe(true);
    expect(isDryDay(day("2025-01-01", { precip: 1 }))).toBe(false);
    expect(isDryDay(day("2025-01-01", { precip: null }))).toBe(false);
  });

  it("روز گرما یعنی بیشینه‌ی ۳۵ درجه یا بالاتر", () => {
    expect(isHeatDay(day("2025-01-01", { tmax: 35 }))).toBe(true);
    expect(isHeatDay(day("2025-01-01", { tmax: 34.9 }))).toBe(false);
    expect(isHeatDay(day("2025-01-01", { tmax: null }))).toBe(false);
  });
});

describe("longestSpan", () => {
  it("طولانی‌ترین دوره‌ی متوالی را با تاریخ شروع و پایان برمی‌گرداند", () => {
    const days = [
      day("2025-01-01", { precip: 0 }),
      day("2025-01-02", { precip: 0 }),
      day("2025-01-03", { precip: 5 }),
      day("2025-01-04", { precip: 0 }),
      day("2025-01-05", { precip: 0 }),
      day("2025-01-06", { precip: 0 }),
      day("2025-01-07", { precip: 2 }),
    ];
    const span = longestSpan(days, isDryDay);
    expect(span.length).toBe(3);
    expect(span.start).toBe("2025-01-04");
    expect(span.end).toBe("2025-01-06");
  });

  it("وقتی هیچ روزی شرط را ندارد طول صفر برمی‌گردد", () => {
    const span = longestSpan([day("2025-01-01", { precip: 9 })], isDryDay);
    expect(span).toEqual({ length: 0, start: null, end: null });
  });
});

describe("frostDates", () => {
  it("آخرین یخبندان بهاره و اولین یخبندان پاییزه را جدا می‌کند", () => {
    const days = [
      day("2025-01-05", { tmin: -3 }), // زمستان — در بهاره دخیل نیست ولی نیمه‌ی اول است
      day("2025-03-21", { tmin: -1 }),
      day("2025-04-15", { tmin: -2 }), // آخرین یخبندان بهاره
      day("2025-05-02", { tmin: 3 }),
      day("2025-10-22", { tmin: -1 }), // اولین یخبندان پاییزه
      day("2025-11-10", { tmin: -6 }),
    ];
    expect(frostDates(days)).toEqual({ lastSpringFrost: "2025-04-15", firstAutumnFrost: "2025-10-22" });
  });

  it("بدون یخبندان هر دو مقدار null است", () => {
    expect(frostDates([day("2025-01-01", { tmin: 2 })])).toEqual({ lastSpringFrost: null, firstAutumnFrost: null });
  });
});

describe("dominantWindDir و windRoseBins", () => {
  it("جهت غالب از میانگین وزنی بادها محاسبه می‌شود", () => {
    const days = [
      day("2025-01-01", { windDir: 0, windMax: 10 }),
      day("2025-01-02", { windDir: 350, windMax: 10 }),
      day("2025-01-03", { windDir: 10, windMax: 10 }),
    ];
    const dir = dominantWindDir(days);
    expect(dir).not.toBeNull();
    expect(Math.abs(dir ?? 999)).toBeLessThan(15); // تقریباً شمال
  });

  it("بدون داده‌ی باد null برمی‌گردد", () => {
    expect(dominantWindDir([day("2025-01-01")])).toBeNull();
  });

  it("روزها در هشت سکتور جهت شمرده می‌شوند", () => {
    const days = [
      day("2025-01-01", { windDir: 20 }), // شمال (سکتور ۰)
      day("2025-01-02", { windDir: 350 }), // شمال
      day("2025-01-03", { windDir: 180 }), // جنوب (سکتور ۴)
    ];
    const bins = windRoseBins(days);
    expect(bins[0]).toBe(2);
    expect(bins[4]).toBe(1);
    expect(bins.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe("monthly", () => {
  const days = [
    day("2025-03-25", { month: 1, tmean: 10, tmax: 15, tmin: 5, precip: 2, snow: 1, sunshine: 3600, daylight: 39600 }),
    day("2025-04-01", { month: 2, tmean: 20, tmax: 26, tmin: 12, precip: 0, snow: 0, sunshine: 7200, daylight: 43200 }),
    day("2025-04-10", { month: 1, tmean: 12, tmax: 18, tmin: 6, precip: 6, snow: null, sunshine: null, daylight: 37800 }),
    day("2025-05-01", { month: 2, tmean: 22, tmax: 30, tmin: 14, precip: 0.4, snow: 0, sunshine: 3600, daylight: 45000 }),
  ];

  it("بر اساس ماه شمسی گروه‌بندی و میانگین/جمع می‌گیرد", () => {
    const months = monthly(days);
    const farvardin = months[0];
    const ordibehesht = months[1];
    expect(farvardin.mean).toBeCloseTo(11, 5);
    expect(farvardin.max).toBe(18);
    expect(farvardin.min).toBe(5);
    expect(farvardin.rain).toBe(8);
    expect(farvardin.snow).toBe(1);
    expect(ordibehesht.rain).toBeCloseTo(0.4, 5);
  });

  it("روزهای بارانی/برفی با آستانه‌ی ۱ میلی‌متر شمرده می‌شوند", () => {
    const months = monthly(days);
    expect(months[0].rainyDays).toBe(2); // روزهای ۲ و ۶ میلی‌متری
    expect(months[1].rainyDays).toBe(0); // ۰٫۴ میلی‌متر روز بارانی نیست
    expect(months[0].snowyDays).toBe(1);
    expect(months[1].snowyDays).toBe(0);
  });

  it("ساعات آفتابی و میانگین طول روز از ثانیه به ساعت تبدیل می‌شوند", () => {
    const months = monthly(days);
    expect(months[0].sunshineHours).toBeCloseTo(1, 5); // فقط ۳۶۰۰ ثانیه؛ روز دیگر داده ندارد
    expect(months[1].sunshineHours).toBeCloseTo(3, 5); // ۷۲۰۰+۳۶۰۰
    expect(months[0].daylightAvgHours).toBeCloseTo(10.75, 5); // (۱۱+۱۰٫۵)/۲
    expect(months[1].daylightAvgHours).toBeCloseTo(12.25, 5); // (۱۲+۱۲٫۵)/۲
  });

  it("ماه‌های بدون داده مقدار null می‌گیرند", () => {
    const months = monthly(days);
    expect(months[4].rain).toBeNull();
    expect(months[4].rainyDays).toBeNull();
  });
});

describe("summarizeYear", () => {
  const days = [
    day("2025-01-10", { month: 10, tmean: 2, tmax: 6, tmin: -2, precip: 0, snow: 4, gust: 30, windMax: 15, windDir: 300, appMax: 3, appMin: -6, sunshine: 3600, daylight: 36000, code: 71 }),
    day("2025-06-20", { month: 4, tmean: 30, tmax: 38, tmin: 22, precip: 0, snow: 0, gust: 45, windMax: 25, windDir: 90, appMax: 41, appMin: 24, sunshine: 43200, daylight: 50400, code: 0 }),
    day("2025-06-21", { month: 4, tmean: 31, tmax: 36, tmin: 23, precip: 0.2, snow: 0, gust: 20, windMax: 12, windDir: 90, appMax: 39, appMin: 25, sunshine: 39600, daylight: 50400, code: 95 }),
    day("2025-06-22", { month: 4, tmean: 32, tmax: 40, tmin: 24, precip: 0, snow: 0, gust: 18, windMax: 10, windDir: 90, appMax: 44, appMin: 26, sunshine: 41400, daylight: 52200, code: 1 }),
  ];

  it("جمع‌های سالانه درست است", () => {
    const summary = summarizeYear(days);
    expect(summary.totals.rain).toBeCloseTo(0.2, 5);
    expect(summary.totals.snow).toBe(4);
    expect(summary.totals.rainyDays).toBe(0);
    expect(summary.totals.snowyDays).toBe(1);
    expect(summary.totals.hotDays).toBe(3); // ۳۸، ۳۶ و ۴۰
    expect(summary.totals.freezingDays).toBe(1);
    expect(summary.totals.sunshineHours).toBeCloseTo(35.5, 5); // (۳۶۰۰+۴۳۲۰۰+۳۹۶۰۰+۴۱۴۰۰)/۳۶۰۰
    expect(summary.totals.daylightHours).toBeCloseTo(52.5, 5); // (۳۶۰۰۰+۵۰۴۰۰+۵۰۴۰۰+۵۲۲۰۰)/۳۶۰۰
  });

  it("افراط‌ها با تاریخ درست برمی‌گردند", () => {
    const summary = summarizeYear(days);
    expect(summary.hottest?.date).toBe("2025-06-22");
    expect(summary.coldest?.date).toBe("2025-01-10");
    expect(summary.maxGust?.date).toBe("2025-06-20");
    expect(summary.feelsHot?.date).toBe("2025-06-22");
    expect(summary.feelsCold?.date).toBe("2025-01-10");
    expect(summary.longestDay?.date).toBe("2025-06-22");
    expect(summary.shortestDay?.date).toBe("2025-01-10");
  });

  it("ترکیب هوا با دسته‌های weatherCodes شمرده می‌شود", () => {
    const summary = summarizeYear(days);
    expect(summary.weatherCounts.snow).toBe(1);
    expect(summary.weatherCounts.sunny).toBe(2); // کد ۰ و ۱
    expect(summary.weatherCounts.storm).toBe(1);
  });

  it("طولانی‌ترین دوره‌ی گرما و جهت غالب باد استخراج می‌شود", () => {
    const summary = summarizeYear(days);
    expect(summary.longestHeat.length).toBe(3);
    expect(summary.longestHeat.start).toBe("2025-06-20");
    expect(summary.longestHeat.end).toBe("2025-06-22");
    expect(summary.longestDry.length).toBeGreaterThan(0);
    const dir = summary.dominantWind;
    expect(dir).not.toBeNull();
  });
});

describe("cumulativeRain", () => {
  it("بارش تجمعی صعودی و انتهای آن برابر جمع کل است", () => {
    const series = cumulativeRain([
      day("2025-01-01", { precip: 5 }),
      day("2025-01-02", { precip: 0 }),
      day("2025-01-03", { precip: 2.5 }),
    ]);
    expect(series.map((p) => p.total)).toEqual([5, 5, 7.5]);
  });

  it("پایان منحنی تجمعی با جمع میله‌های نمودار ماهانه یکی است", () => {
    const days = [
      day("2025-03-25", { month: 1, precip: 12 }),
      day("2025-04-01", { month: 2, precip: 0 }),
      day("2025-04-10", { month: 1, precip: 3.5 }),
      day("2025-05-01", { month: 2, precip: 7 }),
      day("2025-05-02", { month: 2, precip: null }),
      day("2025-06-01", { month: 3, precip: 0.2 }),
    ];
    const series = cumulativeRain(days);
    const monthlyTotal = monthly(days).reduce((acc, m) => acc + (m.rain ?? 0), 0);
    expect(series[series.length - 1].total).toBeCloseTo(monthlyTotal, 5);
  });
});
