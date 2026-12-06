// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  isFavorite,
  loadFavorites,
  loadLastLocation,
  removeFavorite,
  saveLastLocation,
  toggleFavorite,
} from "../src/client/favorites";
import type { GeocodeSuggestion } from "../src/client/types";

const city = (name: string, lat: number, lon: number): GeocodeSuggestion => ({
  name,
  country: "ایران",
  latitude: lat,
  longitude: lon,
  timezone: "Asia/Tehran",
});

const tehran = city("تهران", 35.69, 51.42);
const tabriz = city("تبریز", 38.08, 46.29);

beforeEach(() => {
  window.localStorage.clear();
});

describe("toggleFavorite", () => {
  it("شهر را اضافه و حذف می‌کند", () => {
    expect(toggleFavorite(tehran)).toBe(true);
    expect(loadFavorites()).toHaveLength(1);
    expect(isFavorite(tehran)).toBe(true);

    expect(toggleFavorite(tehran)).toBe(false);
    expect(loadFavorites()).toHaveLength(0);
    expect(isFavorite(tehran)).toBe(false);
  });

  it("مکان‌های تقریباً یکسان را یک شهر حساب می‌کند", () => {
    toggleFavorite(tehran);
    const nearby = city("تهران", 35.7, 51.43); // ~۱ کیلومتر جابه‌جایی
    expect(isFavorite(nearby)).toBe(true);
    expect(toggleFavorite(nearby)).toBe(false); // حذف می‌کند، اضافه نمی‌کند
  });

  it("بیش از ۸ شهر نگه نمی‌دارد و قدیمی‌ترین را حذف می‌کند", () => {
    for (let i = 0; i < 10; i++) toggleFavorite(city(`شهر${i}`, 30 + i, 50));
    const favorites = loadFavorites();
    expect(favorites).toHaveLength(8);
    expect(favorites[0].name).toBe("شهر2");
    expect(favorites[7].name).toBe("شهر9");
  });
});

describe("removeFavorite", () => {
  it("فقط همان شهر را حذف می‌کند", () => {
    toggleFavorite(tehran);
    toggleFavorite(tabriz);
    removeFavorite(tehran);
    const names = loadFavorites().map((f) => f.name);
    expect(names).toEqual(["تبریز"]);
  });
});

describe("loadFavorites — داده‌ی خراب", () => {
  it("ورودی نامعتبر را فیلتر می‌کند", () => {
    window.localStorage.setItem(
      "havache:favorites",
      JSON.stringify([tehran, { name: "خراب", latitude: "x" }, null, tabriz])
    );
    expect(loadFavorites().map((f) => f.name)).toEqual(["تهران", "تبریز"]);
  });

  it("JSON خراب را بی‌خطا خالی برمی‌گرداند", () => {
    window.localStorage.setItem("havache:favorites", "{not json");
    expect(loadFavorites()).toEqual([]);
  });
});

describe("last location", () => {
  it("آخرین شهر را ذخیره و بازیابی می‌کند", () => {
    saveLastLocation(tabriz);
    expect(loadLastLocation()?.name).toBe("تبریز");
  });

  it("داده‌ی نامعتبر را نمی‌پذیرد", () => {
    window.localStorage.setItem("havache:last", JSON.stringify({ foo: 1 }));
    expect(loadLastLocation()).toBeNull();
  });
});
