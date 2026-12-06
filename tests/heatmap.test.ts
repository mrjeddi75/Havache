import { describe, expect, it } from "vitest";
import { sortedHeatmapCities } from "../src/client/heatmap";
import type { CityExtreme } from "../src/client/types";

const city = (name: string, temperature: number): CityExtreme => ({ name, temperature, weatherCode: 1 });

describe("sortedHeatmapCities", () => {
  it("از گرم‌ترین تا سردترین مرتب می‌کند", () => {
    const sorted = sortedHeatmapCities([city("تبریز", 5), city("اهواز", 32), city("تهران", 18)]);
    expect(sorted.map((c) => c.name)).toEqual(["اهواز", "تهران", "تبریز"]);
  });

  it("آرایه‌ی ورودی را تغییر نمی‌دهد", () => {
    const input = [city("الف", 1), city("ب", 2)];
    sortedHeatmapCities(input);
    expect(input.map((c) => c.name)).toEqual(["الف", "ب"]);
  });

  it("لیست خالی را سالم نگه می‌دارد", () => {
    expect(sortedHeatmapCities([])).toEqual([]);
  });
});
