// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pruneExpiredCache, TtlCache } from "../src/client/cache";

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TtlCache", () => {
  it("مقدار را تا پایان TTL برمی‌گرداند", () => {
    const cache = new TtlCache<number>("test", 10 * 60 * 1000);
    cache.set("a", 42);

    vi.setSystemTime(new Date("2026-01-01T00:09:59Z"));
    expect(cache.get("a")).toBe(42);
  });

  it("بعد از انقضا مقدار را حذف می‌کند", () => {
    const cache = new TtlCache<number>("test", 10 * 60 * 1000);
    cache.set("a", 42);

    vi.setSystemTime(new Date("2026-01-01T00:10:01Z"));
    expect(cache.get("a")).toBeUndefined();
    // ورودی منقضی از storage هم پاک می‌شود
    expect(window.localStorage.getItem("havache:cache:test:a")).toBeNull();
  });

  it("کلیدهای مختلف ایزوله‌اند و مقدار خام JSON سالم می‌ماند", () => {
    const cache = new TtlCache<{ n: number }>("test", 1000);
    cache.set("x", { n: 1 });
    cache.set("y", { n: 2 });
    expect(cache.get("x")).toEqual({ n: 1 });
    expect(cache.get("y")).toEqual({ n: 2 });
    expect(cache.get("missing")).toBeUndefined();
  });

  it("JSON خراب بی‌خطا undefined می‌دهد", () => {
    window.localStorage.setItem("havache:cache:test:bad", "{oops");
    const cache = new TtlCache<number>("test", 1000);
    expect(cache.get("bad")).toBeUndefined();
  });
});

describe("pruneExpiredCache", () => {
  it("ورودی‌های منقضی را حذف و تازه‌ها را نگه می‌دارد", () => {
    const cache = new TtlCache<number>("test", 5 * 60 * 1000);
    cache.set("stale", 1);

    vi.setSystemTime(new Date("2026-01-01T00:10:00Z"));
    cache.set("fresh", 2);

    // ورودی بدون تاریخ انقضا هم باید پاک شود
    window.localStorage.setItem("havache:cache:test:corrupt", "not-json");

    pruneExpiredCache();
    expect(window.localStorage.getItem("havache:cache:test:stale")).toBeNull();
    expect(window.localStorage.getItem("havache:cache:test:corrupt")).toBeNull();
    expect(window.localStorage.getItem("havache:cache:test:fresh")).not.toBeNull();
  });

  it("کلیدهای غیر کش (مثل شهرهای من) دست نمی‌خورند", () => {
    window.localStorage.setItem("havache:favorites", "[]");
    pruneExpiredCache();
    expect(window.localStorage.getItem("havache:favorites")).toBe("[]");
  });
});
