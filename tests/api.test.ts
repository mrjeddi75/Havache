import { describe, expect, it } from "vitest";
import { buildCurrent, buildDaily, buildHourly, buildHourlyToday, resolveGeocodeResult, ERROR_CITY_AMBIGUOUS } from "../src/client/api";

type Forecast = Parameters<typeof buildHourly>[0];

const hours = Array.from({ length: 24 }, (_, h) => `2026-12-02T${String(h).padStart(2, "0")}:00`);

const forecast = {
  utc_offset_seconds: 12600, // Asia/Tehran
  current: {
    time: "2026-12-02T10:00",
    temperature_2m: 12,
    apparent_temperature: 11,
    relative_humidity_2m: 40,
    pressure_msl: 1013,
    wind_speed_10m: 8,
    wind_direction_10m: 180,
    weather_code: 1,
    is_day: 1,
    uv_index: 6.2,
  },
  hourly: {
    time: hours,
    temperature_2m: hours.map((_, i) => 5 + i * 0.5),
    weather_code: hours.map(() => 1),
    precipitation_probability: hours.map(() => 10),
    precipitation: hours.map(() => 0),
    is_day: hours.map(() => 1),
    visibility: hours.map(() => 10000),
  },
  daily: {
    time: Array.from({ length: 7 }, (_, i) => `2026-12-0${2 + i}`),
    weather_code: [1, 2, 61, 3, 0, 1, 2],
    temperature_2m_max: [12, 13, 11, 9, 10, 14, 15],
    temperature_2m_min: [2, 3, 1, 0, 1, 4, 5],
    precipitation_probability_max: [10, 20, 80, 0, 0, 10, 15],
    precipitation_sum: [0, 0, 4.2, 0, 0, 0, 0],
    sunrise: hours.slice(0, 7).map((t) => t.replace("T00:00", "T06:50")),
    sunset: hours.slice(0, 7).map((t) => t.replace("T00:00", "T16:55")),
    uv_index_max: [3, 3, 1, 2, 2, 3, 3],
    wind_speed_10m_max: [10, 12, 20, 8, 9, 11, 13],
  },
} as unknown as Forecast;

describe("buildHourly", () => {
  // ۱۰:۰۰ تهران = ۰۶:۳۰ UTC
  const nowMs = Date.UTC(2026, 11, 2, 6, 30);

  it("پنجره ۲۴ ساعته را از ساعت محلی امروز شهر شروع می‌کند", () => {
    const entries = buildHourly(forecast, nowMs);
    expect(entries[0].time).toBe("2026-12-02T10:00");
    expect(entries).toHaveLength(14);
  });

  it("بدون افست شهر، پنجره به عقب می‌افتد (باگ قبلی)", () => {
    const wrong = buildHourly({ ...forecast, utc_offset_seconds: 0 } as Forecast, nowMs);
    expect(wrong[0].time).toBe("2026-12-02T06:00");
  });
});

describe("buildHourlyToday", () => {
  it("همه ۲۴ ساعت امروز را برمی‌گرداند، از نیمه‌شب", () => {
    const today = buildHourlyToday(forecast);
    expect(today).toHaveLength(24);
    expect(today[0].time).toBe("2026-12-02T00:00");
    expect(today[23].time).toBe("2026-12-02T23:00");
  });
});

describe("buildDaily", () => {
  it("هفت روز را با مقادیر درست نگاشت می‌کند", () => {
    const daily = buildDaily(forecast);
    expect(daily).toHaveLength(7);
    expect(daily[2].precipitationSum).toBeCloseTo(4.2);
    expect(daily[0].sunrise).toBe("2026-12-02T06:50");
  });
});


describe("buildCurrent", () => {
  it("uses the instantaneous UV index, not the daily maximum", () => {
    const current = buildCurrent(forecast);
    expect(current.uvIndex).toBe(6.2);
    expect(current.uvIndex).not.toBe(forecast.daily.uv_index_max[0]);
  });
});

describe("resolveGeocodeResult", () => {
  const tehran = {
    name: "Tehran",
    admin1: "Tehran",
    country: "Iran",
    latitude: 35.7,
    longitude: 51.4,
    timezone: "Asia/Tehran",
  };

  it("selects the sole exact city-name match from multiple candidates", () => {
    const result = resolveGeocodeResult([
      { ...tehran, name: "Tehran" },
      { ...tehran, name: "Tehran County", latitude: 35.5 },
    ], "Tehran");
    expect(result?.name).toBe("Tehran");
  });

  it("rejects multiple exact matches instead of guessing", () => {
    expect(() => resolveGeocodeResult([
      tehran,
      { ...tehran, admin1: "Other Province", latitude: 36.1 },
    ], "Tehran")).toThrow(ERROR_CITY_AMBIGUOUS);
  });

  it("accepts a single non-exact geocoding result", () => {
    expect(resolveGeocodeResult([{ ...tehran, name: "Tehran Province" }], "Tehran")?.name)
      .toBe("Tehran Province");
  });
});
