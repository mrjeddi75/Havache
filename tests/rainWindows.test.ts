import { describe, expect, it } from "vitest";
import { groupRainWindows, type RainHour } from "../src/client/rainWindows";

const hour = (time: string, precip = 0, prob = 0): RainHour => ({
  time: `2026-12-02T${time}:00`,
  precipitation: precip,
  precipitationProbability: prob,
});

describe("groupRainWindows", () => {
  it("ساعت‌های پیوسته را یک پنجره می‌کند", () => {
    const windows = groupRainWindows([hour("02:00", 1), hour("03:00", 2), hour("04:00", 0.5)]);
    expect(windows).toEqual([{ start: "2026-12-02T02:00:00", end: "2026-12-02T04:00:00" }]);
  });

  it("ساعت‌های جدا را پنجره‌های جدا می‌کند", () => {
    const windows = groupRainWindows([hour("02:00", 1), hour("03:00", 1), hour("08:00", 1), hour("09:00", 1), hour("20:00", 1)]);
    expect(windows.map((w) => [w.start.slice(11, 16), w.end.slice(11, 16)])).toEqual([
      ["02:00", "03:00"],
      ["08:00", "09:00"],
      ["20:00", "20:00"],
    ]);
  });

  it("یک ساعت تکی، پنجره‌ی تک‌ساعته می‌شود", () => {
    const windows = groupRainWindows([hour("14:00", 0.5)]);
    expect(windows).toHaveLength(1);
    expect(windows[0].start).toBe(windows[0].end);
  });

  it("ساعت‌های خشک را نادیده می‌گیرد", () => {
    const windows = groupRainWindows([hour("01:00"), hour("02:00", 0.05, 49)]);
    expect(windows).toEqual([]);
  });

  it("احتمال بالای ۵۰٪ حتی بدون بارش، خیس حساب می‌شود", () => {
    const windows = groupRainWindows([hour("05:00", 0, 50)]);
    expect(windows).toHaveLength(1);
    expect(windows[0].start).toBe("2026-12-02T05:00:00");
  });
});
