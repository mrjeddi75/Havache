import { describe, expect, it } from "vitest";
import { conditionTip, describeWeatherCode, windDirectionLabel } from "../src/client/weatherCodes";

describe("describeWeatherCode", () => {
  it("کدهای شناخته‌شده را برچسب و دسته درست می‌دهد", () => {
    expect(describeWeatherCode(0)).toMatchObject({ label: "صاف", icon: "clear", category: "sunny" });
    expect(describeWeatherCode(61)).toMatchObject({ category: "rain" });
    expect(describeWeatherCode(75)).toMatchObject({ category: "snow" });
    expect(describeWeatherCode(95)).toMatchObject({ category: "storm" });
    expect(describeWeatherCode(45)).toMatchObject({ category: "fog" });
  });

  it("کد ناشناخته به پیش‌فرض امن برمی‌گردد", () => {
    expect(describeWeatherCode(42)).toMatchObject({ label: "نامشخص", category: "cloudy" });
  });
});

describe("windDirectionLabel", () => {
  it("درجه را به سمت قطب‌نما تبدیل می‌کند", () => {
    expect(windDirectionLabel(0)).toBe("شمال");
    expect(windDirectionLabel(45)).toBe("شمال‌شرق");
    expect(windDirectionLabel(180)).toBe("جنوب");
    expect(windDirectionLabel(270)).toBe("غرب");
  });

  it("گوشه‌ها و مقدار دورانی را درست می‌چرخاند", () => {
    expect(windDirectionLabel(350)).toBe("شمال");
    expect(windDirectionLabel(360)).toBe("شمال");
  });
});

describe("conditionTip", () => {
  it("وضعیت‌های خطرناک اولویت دارند", () => {
    expect(conditionTip({ category: "storm", temperature: 22, windSpeed: 5 })).toContain("بیرون از خانه");
    expect(conditionTip({ category: "rain", temperature: 22, windSpeed: 5 })).toContain("چتر");
    expect(conditionTip({ category: "snow", temperature: -2, windSpeed: 5 })).toContain("برف");
    expect(conditionTip({ category: "fog", temperature: 10, windSpeed: 5 })).toContain("رانندگی");
  });

  it("باد شدید حتی در هوای صاف هشدار می‌دهد", () => {
    expect(conditionTip({ category: "sunny", temperature: 22, windSpeed: 45 })).toContain("باد");
  });

  it("دمای بالا و پایین پیام مناسب می‌دهد", () => {
    expect(conditionTip({ category: "sunny", temperature: 41, windSpeed: 5 })).toContain("خیلی گرمه");
    expect(conditionTip({ category: "sunny", temperature: 33, windSpeed: 5 })).toContain("ضدآفتاب");
    expect(conditionTip({ category: "sunny", temperature: 15, windSpeed: 5 })).toContain("سرما");
    expect(conditionTip({ category: "sunny", temperature: 22, windSpeed: 5 })).toContain("لذت ببرید");
  });
});
