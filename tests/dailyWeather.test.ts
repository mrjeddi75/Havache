import { describe, expect, it } from "vitest";
import {
  assembleData,
  buildCaption,
  buildCardSvg,
  pickDaily,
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

  it("کپشن شامل شهر، دما و نکته است", () => {
    const caption = buildCaption(data);
    expect(caption).toContain("اصفهان");
    expect(caption).toContain("۸°");
    expect(caption).toContain("Open-Meteo");
  });
});
