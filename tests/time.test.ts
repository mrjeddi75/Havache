import { describe, expect, it } from "vitest";
import { addDays, cityTimeMs, todayInZone, yearsBefore } from "../src/client/time";

const TEHRAN_OFFSET = 3.5 * 3600;

describe("cityTimeMs", () => {
  it("ساعت محلی شهر را با افست همان شهر به UTC تبدیل می‌کند", () => {
    const ms = cityTimeMs("2026-12-02T10:00", TEHRAN_OFFSET);
    expect(ms).toBe(Date.UTC(2026, 11, 2, 6, 30));
  });

  it("تفاوت تایم‌زون شهر را در مقایسه با مرورگر حذف می‌کند", () => {
    const tehran = cityTimeMs("2026-12-02T10:00", TEHRAN_OFFSET);
    const istanbul = cityTimeMs("2026-12-02T10:00", 3 * 3600);
    // ۱۰:۰۰ تهران = ۰۶:۳۰ UTC و ۱۰:۰۰ استانبول = ۰۷:۰۰ UTC
    expect((tehran as number) - (istanbul as number)).toBe(-30 * 60 * 1000);
  });

  it("ورودی نامعتبر را رد می‌کند", () => {
    expect(cityTimeMs("فردا", TEHRAN_OFFSET)).toBeNull();
    expect(cityTimeMs("", TEHRAN_OFFSET)).toBeNull();
  });
});

describe("todayInZone", () => {
  it("نزدیک نیمه‌شب، تاریخ تهران را روز بعد می‌دهد", () => {
    const now = new Date("2026-12-01T21:00:00.000Z"); // ۰۰:۳۰ تهران
    expect(todayInZone("Asia/Tehran", now)).toBe("2026-12-02");
    expect(todayInZone("UTC", now)).toBe("2026-12-01");
  });

  it("تایم‌زون نامعتبر را بی‌خطا مدیریت می‌کند", () => {
    expect(todayInZone("Mars/Olympus", new Date("2026-12-01T10:00:00.000Z"))).toMatch(/^2026-12-01$/);
  });
});

describe("addDays / yearsBefore", () => {
  it("روز و سال را درست جابه‌جا می‌کند", () => {
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(yearsBefore("2026-12-01", 10)).toBe("2016-12-01");
  });

  it("۲۹ فوریه را در سال غیرکبیسه به آخر ماه محدود می‌کند", () => {
    expect(yearsBefore("2024-02-29", 10)).toBe("2014-02-28");
    // سال مقصد کبیسه است → ۲۹ فوریه حفظ می‌شود
    expect(yearsBefore("2024-02-29", 4)).toBe("2020-02-29");
  });
});
