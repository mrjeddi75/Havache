import { describe, expect, it } from "vitest";
import {
  assembleData,
  buildCaption,
  deg,
  buildCardSvg,
  formatDateLabel,
  pickDaily,
  pickRestOfDay,
  tipFor,
  toFaDigits,
  weatherInfo,
} from "../scripts/send-daily-weather.mjs";

describe("toFaDigits", () => {
  it("ارقام لاتین را فارسی می‌کند", () => {
    expect(toFaDigits("12.5")).toBe("۱۲٫۵");
    expect(toFaDigits("06:52")).toBe("۰۶:۵۲");
    expect(toFaDigits("1404")).toBe("۱۴۰۴");
  });
});

describe("weatherInfo", () => {
  it("کدهای WMO را به برچسب و نوع فارسی تبدیل می‌کند", () => {
    expect(weatherInfo(0)).toEqual({ label: "صاف", kind: "sunny" });
    expect(weatherInfo(2).kind).toBe("sunny");
    expect(weatherInfo(3).kind).toBe("cloudy");
    expect(weatherInfo(63).kind).toBe("rain");
    expect(weatherInfo(75).kind).toBe("snow");
    expect(weatherInfo(95).kind).toBe("storm");
    expect(weatherInfo(null).kind).toBe("cloudy");
  });
});

describe("tipFor", () => {
  it("با توجه به شرایط پیام مناسب می‌دهد", () => {
    expect(tipFor({ rainProb: 80 })).toContain("چتر");
    expect(tipFor({ rainProb: 0, tmax: 40 })).toContain("گرم");
    expect(tipFor({ rainProb: 0, tmax: 20, uv: 9 })).toContain("ضدآفتاب");
    expect(tipFor({ rainProb: 0, tmax: 10, tmin: -3 })).toContain("گرم بپوش");
    expect(
      tipFor({ rainProb: 0, tmax: 10, tmin: 5, uv: 2, wind: 3 }),
    ).toContain("روز خوبی");
  });
});

describe("pickDaily و assembleData", () => {
  const raw = {
    daily: {
      temperature_2m_max: [12, 15],
      temperature_2m_min: [3, 5],
      precipitation_probability_max: [70, null],
      wind_speed_10m_max: [18, 22],
      uv_index_max: [2, 3],
      sunrise: ["2026-12-06T06:52", "2026-12-07T06:53"],
      sunset: ["2026-12-06T16:59", "2026-12-07T16:59"],
      weather_code: [61, 3],
    },
  };

  it("ستون‌های هر روز را می‌خواند و ساعت‌ها را فارسی می‌کند", () => {
    const day0 = pickDaily(raw, 0);
    expect(day0.tmax).toBe(12);
    expect(day0.sunrise).toBe("06:52");
    const day1 = pickDaily(raw, 1);
    expect(day1.rainProb).toBeNull();
  });

  it("داده‌ی کارت را کامل می‌سازد", () => {
    const data = assembleData(
      "تهران",
      "تهران، ایران",
      "شنبه ۱۵ آذر ۱۴۰۴",
      { temp: 8, feelsLike: 5, code: 61 },
      pickDaily(raw, 0),
      pickDaily(raw, 1),
    );
    expect(data.city).toBe("تهران");
    expect(data.conditionLabel).toBe("بارانی");
    expect(data.sunrise).toBe("۰۶:۵۲");
    expect(data.tip).toContain("چتر");
    expect(data.tomorrow?.conditionLabel).toBe("ابری");
  });
});

describe("buildCardSvg و buildCaption", () => {
  const data = assembleData(
    "اصفهان",
    "اصفهان، ایران",
    "شنبه ۱۵ آذر ۱۴۰۴",
    { temp: 8, feelsLike: 5, code: 61 },
    pickDaily(
      {
        daily: {
          temperature_2m_max: [12],
          temperature_2m_min: [3],
          precipitation_probability_max: [70],
          wind_speed_10m_max: [18],
          uv_index_max: [2],
          sunrise: ["2026-12-06T06:52"],
          sunset: ["2026-12-06T16:59"],
          weather_code: [61],
        },
      },
      0,
    ),
    null,
  );

  it("SVG کارت شامل نام شهر، تاریخ و ریشه‌ی svg است", () => {
    const svg = buildCardSvg(data);
    expect(svg).toContain("<svg");
    expect(svg).toContain("اصفهان");
    expect(svg).toContain("شنبه ۱۵ آذر ۱۴۰۴");
    expect(svg).toContain("Vazirmatn");
  });

  it("deg نشان درجه را در ایزوله‌ی LTR کنار عدد نگه می‌دارد", () => {
    expect(deg(8)).toBe("\u2066۸°\u2069");
    expect(deg(7.4)).toBe("\u2066۷°\u2069");
    expect(deg(null)).toBe("—");
  });

  it("کارت فقط برای عدد اصلی نشان درجه دارد و احساس دما را حذف کرده است", () => {
    const svg = buildCardSvg(data);
    expect(svg).toContain("\u2066۸°\u2069");
    expect(svg).not.toContain("احساس دما");
    expect(svg).not.toContain("۸° ·");
  });

  it("کپشن شامل شهر، دما و نکته است و نه تگ خام و نه نام Open-Meteo", () => {
    const caption = buildCaption(data);
    expect(caption).toContain("اصفهان");
    expect(caption).toContain("۸°");
    expect(caption).not.toContain("<b>");
    expect(caption).not.toContain("Open-Meteo");
    expect(caption).toContain("💡");
  });
});

describe("pickRestOfDay — چشم‌انداز تا شب", () => {
  const raw = {
    hourly: {
      time: [
        "2026-12-07T06:00",
        "2026-12-07T09:00",
        "2026-12-07T13:00",
        "2026-12-07T19:00",
        "2026-12-07T22:00",
        "2026-12-08T09:00",
      ],
      temperature_2m: [5, 9, 13, 8, 4, 10],
      precipitation_probability: [10, 20, 60, 40, 5, 0],
      wind_speed_10m: [8, 12, 20, 15, 6, 9],
    },
  };

  it("فقط ساعات باقی‌مانده‌ی امروز را در بازه‌ها می‌گیرد", () => {
    const rest = pickRestOfDay(raw, 8, "2026-12-07")!;
    // ساعت ۶ گذشته؛ صبح فقط ساعت ۹ می‌ماند
    expect(rest.segments.map((s: { label: string }) => s.label)).toEqual([
      "صبح",
      "بعدازظهر",
      "عصر",
      "شب",
    ]);
    expect(rest.segments[0].temp).toBe(9);
    expect(rest.tmax).toBe(13);
    expect(rest.tmin).toBe(4);
    expect(rest.rainProb).toBe(60);
    expect(rest.wind).toBe(20);
  });

  it("بازه‌های گذشته حذف و ساعات فردا نادیده گرفته می‌شوند", () => {
    const rest = pickRestOfDay(raw, 19, "2026-12-07")!;
    expect(rest.segments.map((s: { label: string }) => s.label)).toEqual([
      "عصر",
      "شب",
    ]);
    expect(rest.tmax).toBe(8);
    expect(rest.tmin).toBe(4);
  });

  it("بدون داده‌ی ساعتی null می‌دهد", () => {
    expect(pickRestOfDay({ daily: {} }, 8, "2026-12-07")).toBeNull();
    expect(pickRestOfDay(raw, 23, "2026-12-07")).toBeNull();
  });
});

describe("formatDateLabel", () => {
  it("تاریخ فارسی با چیدمان ثابت می‌سازد", () => {
    const label = formatDateLabel(new Date("2026-12-07T12:00:00Z"));
    expect(label).toMatch(/^\S+ \S+ \S+ \S+$/);
    expect(label).toContain("آذر");
    expect(label).toContain("۱۴۰۵");
    expect(label).not.toContain("،");
  });
});
