import { defineConfig } from "vitest/config";

// تست‌ها فقط منطق خالص (زمان، ارقام، انرژی، رنگ، قواعد «امروز می‌شه») را می‌سنجند.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
