import { describe, expect, it } from "vitest";
import { evaluateActivities, type ActivityInput } from "../src/client/canIDo";

/** ترتیب خروجی: چتر، رخت، ماشین، ورزش، پیک‌نیک، ضدآفتاب */
const [UMBRELLA, LAUNDRY, CAR_WASH, EXERCISE, PICNIC, SUNSCREEN] = [0, 1, 2, 3, 4, 5];

const mildDay: ActivityInput = {
  temperature: 22,
  humidity: 40,
  windSpeed: 10,
  uvIndex: 2,
  category: "sunny",
  precipToday: 5,
  precipTomorrow: 5,
  aqi: 30,
};

describe("evaluateActivities — روز معتدل و صاف", () => {
  const acts = evaluateActivities(mildDay);

  it("همه فعالیت‌ها مجازند", () => {
    for (const a of acts) expect(a.level).toBe("good");
    expect(acts[UMBRELLA].verdict).toBe("لازم نیست");
    expect(acts[LAUNDRY].verdict).toBe("بله");
    expect(acts[SUNSCREEN].verdict).toBe("لازم نیست");
  });
});

describe("evaluateActivities — روز بارانی", () => {
  const acts = evaluateActivities({ ...mildDay, category: "rain", precipToday: 60 });

  it("چتر توصیه می‌شود و بقیه محدودند", () => {
    expect(acts[UMBRELLA].level).toBe("warn");
    expect(acts[UMBRELLA].verdict).toBe("ببر");
    expect(acts[LAUNDRY].level).toBe("bad");
    expect(acts[CAR_WASH].level).toBe("bad");
    expect(acts[EXERCISE].level).toBe("bad");
    expect(acts[PICNIC].level).toBe("bad");
  });
});

describe("evaluateActivities — یخبندان و گرمای شدید", () => {
  it("زیر صفر رخت و ورزش ممنوع می‌شود", () => {
    const acts = evaluateActivities({ ...mildDay, temperature: -5, category: "snow" });
    expect(acts[LAUNDRY].level).toBe("bad");
    expect(acts[EXERCISE].level).toBe("bad");
    expect(acts[UMBRELLA].verdict).toBe("کلاه و گرم");
  });

  it("بالای ۳۶ درجه ورزش و پیک‌نیک ممنوع می‌شود", () => {
    const acts = evaluateActivities({ ...mildDay, temperature: 38 });
    expect(acts[EXERCISE].level).toBe("bad");
    expect(acts[PICNIC].level).toBe("bad");
  });
});

describe("evaluateActivities — فرابنفش", () => {
  it("آستانه‌های ۳ و ۶ و ۸ را درست رده‌بندی می‌کند", () => {
    expect(evaluateActivities({ ...mildDay, uvIndex: 2 })[SUNSCREEN].verdict).toBe("لازم نیست");
    expect(evaluateActivities({ ...mildDay, uvIndex: 4 })[SUNSCREEN].verdict).toBe("بهتره بزنی");
    expect(evaluateActivities({ ...mildDay, uvIndex: 7 })[SUNSCREEN].verdict).toBe("لازمه");
    expect(evaluateActivities({ ...mildDay, uvIndex: 9 })[SUNSCREEN].verdict).toBe("حتماً");
    expect(evaluateActivities({ ...mildDay, uvIndex: 9 })[SUNSCREEN].level).toBe("bad");
  });
});

describe("evaluateActivities — کیفیت هوا و باد", () => {
  it("AQI بالای ۱۵۰ ورزش را ممنوع و بقیه را محتاط می‌کند", () => {
    const acts = evaluateActivities({ ...mildDay, aqi: 160 });
    expect(acts[EXERCISE].level).toBe("bad");
    expect(acts[LAUNDRY].level).toBe("warn");
    expect(acts[CAR_WASH].level).toBe("warn");
    expect(acts[PICNIC].level).toBe("bad");
  });

  it("باد خیلی شدید ورزش را ممنوع و ماشین را محتاط می‌کند", () => {
    const acts = evaluateActivities({ ...mildDay, windSpeed: 55 });
    expect(acts[EXERCISE].level).toBe("bad");
    expect(acts[CAR_WASH].level).toBe("warn");
  });

  it("AQI نامعلوم (null) فعالیت‌ها را مختل نمی‌کند", () => {
    const acts = evaluateActivities({ ...mildDay, aqi: null });
    for (const a of acts) expect(a.level).toBe("good");
  });
});
