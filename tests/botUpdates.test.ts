import { describe, expect, it } from "vitest";
import { classifyText } from "../scripts/bot-updates.mjs";

describe("classifyText — تشخیص پیام کاربر", () => {
  it("دستورها و پیام‌های خالی را راهنما/نادیده می‌کند", () => {
    expect(classifyText("/start").kind).toBe("help");
    expect(classifyText("/help").kind).toBe("help");
    expect(classifyText("   ")).toEqual({ kind: "ignore" });
    expect(classifyText(undefined)).toEqual({ kind: "ignore" });
    expect(classifyText("x".repeat(61)).kind).toBe("help");
  });

  it("متن کوتاه را نام شهر می‌داند", () => {
    expect(classifyText("تبریز")).toEqual({ kind: "city", city: "تبریز" });
    expect(classifyText("  Tabriz  ")).toEqual({
      kind: "city",
      city: "Tabriz",
    });
    expect(classifyText("نیشابور").city).toBe("نیشابور");
  });
});
