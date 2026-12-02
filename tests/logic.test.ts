import { describe, expect, it } from "vitest";
import { faNum, toFaDigits } from "../src/client/faDigits";
import { readableTextOn } from "../src/client/heatColor";
import { computeEnergyNeed } from "../src/client/energy";

describe("toFaDigits / faNum", () => {
  it("ارقام لاتین را فارسی می‌کند", () => {
    expect(toFaDigits("26°")).toBe("۲۶°");
    expect(toFaDigits("11.4°")).toBe("۱۱٫۴°");
  });

  it("برای عدد نامعتبر خط تیره می‌دهد", () => {
    expect(faNum(Number.NaN)).toBe("—");
    expect(faNum(3.14, 1)).toBe("۳٫۱");
  });
});

describe("readableTextOn", () => {
  it("روی زرد روشن متن تیره و روی آبی تیره متن سفید می‌گذارد", () => {
    expect(readableTextOn("rgb(245, 198, 35)")).toBe("#101820");
    expect(readableTextOn("rgb(30, 111, 217)")).toBe("#ffffff");
  });

  it("ورودی نامعتبر را با سفید پاسخ می‌دهد", () => {
    expect(readableTextOn("red")).toBe("#ffffff");
  });
});

describe("computeEnergyNeed", () => {
  it("درجه‌روز گرمایش و سرمایش را جمع می‌زند", () => {
    const need = computeEnergyNeed([
      { temperatureMax: 10, temperatureMin: 2 }, // میانگین ۶ → ۱۲ HDD
      { temperatureMax: 32, temperatureMin: 22 }, // میانگین ۲۷ → ۳ CDD
    ]);
    expect(need.heating).toBe(12);
    expect(need.cooling).toBe(3);
    expect(need.heatingLevel).toBe("low");
    expect(need.coolingLevel).toBe("low");
    expect(need.peakHeatingIndex).toBe(0);
    expect(need.peakCoolingIndex).toBe(1);
  });

  it("هفته معتدل را بدون نیاز نشان می‌دهد", () => {
    const need = computeEnergyNeed([{ temperatureMax: 22, temperatureMin: 16 }]);
    expect(need.heatingLevel).toBe("none");
    expect(need.coolingLevel).toBe("none");
  });
});
