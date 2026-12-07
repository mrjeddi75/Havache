// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * تست اتصال صفحه‌ی گزارشات: اگر شناسه‌ای در HTML جا بماند یا جا به جا شود،
 * بارگذاری ماژول (init) با خطا مواجه می‌شود و همین تست قرمز می‌شود.
 */
describe("reports page wiring", () => {
  it("init بدون خطا اجرا می‌شود و گزینه‌ها را می‌سازد", async () => {
    const html = readFileSync(resolve(__dirname, "../src/client/reports.html"), "utf8");
    const body = html.slice(html.indexOf("<body>") + "<body>".length, html.indexOf("</body>"));
    document.body.innerHTML = body;
    if (typeof window.matchMedia !== "function") {
      window.matchMedia = ((query: string) => ({ matches: false, media: query })) as typeof window.matchMedia;
    }
    await import("../src/client/reports");
    const citySelect = document.getElementById("city-select") as HTMLSelectElement;
    const yearSelect = document.getElementById("year-select") as HTMLSelectElement;
    expect(citySelect.options.length).toBeGreaterThan(20); // شهرها اضافه شده‌اند
    expect(yearSelect.options.length).toBeGreaterThan(50); // سال‌ها تا ۱۳۱۹
    expect(document.getElementById("report-results")?.hidden).toBe(true);
    // همه‌ی شناسه‌هایی که render لمس می‌کند باید در HTML باشند
    const renderIds = [
      "report-title", "report-subtitle", "average-temp", "max-temp", "min-temp",
      "total-rain", "rainy-days", "total-snow", "snowy-days", "sunshine-total",
      "plain-summary", "heatmap", "cumulative-chart", "cumulative-note",
      "weather-bar", "weather-legend", "wind-stats", "wind-rose",
      "sunshine-chart", "sunshine-note", "daylight-chart", "daylight-note",
      "record-cards", "monthly-rows", "month-detail", "month-detail-title",
      "month-detail-chips", "month-detail-chart", "data-note",
    ];
    for (const id of renderIds) {
      expect(document.getElementById(id), `missing #${id}`).not.toBeNull();
    }
  });
});
