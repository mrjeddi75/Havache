import type { CityExtreme } from "./types.js";

/**
 * ترتیب نقشه‌ی گرمایی: از گرم‌ترین شهر تا سردترین شهر.
 * (خروجی copy جدید است تا آرایه‌ی ورودی دست‌نخورده بماند.)
 */
export function sortedHeatmapCities(cities: CityExtreme[]): CityExtreme[] {
  return [...cities].sort((a, b) => b.temperature - a.temperature);
}
