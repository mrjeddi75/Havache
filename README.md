# هواچه — Persian Weather Site

سایت آب‌وهوای فارسی (RTL) با داده‌ی Open-Meteo. **کاملاً استاتیک است**: بدون سرور، بدون دیتابیس، بدون کلید API.
مرورگر مستقیم از Open-Meteo داده می‌گیرد و نتیجه‌ها را چند دقیقه در `localStorage` کش می‌کند.

A fully static site (TypeScript → one JS bundle). It calls Open-Meteo straight from the browser
(free, keyless, CORS-enabled), so it can be hosted anywhere that serves files.

## Run locally

```bash
npm install
npm run build      # -> dist/ (minified)
npm run preview    # http://localhost:3000
npm run lint       # ESLint (JS + TS)
npm test           # تست‌های واحد (زمان، ارقام، انرژی، کنتراست، قواعد «امروز می‌شه»، کش، شهرهای من، پنجره‌ی بارش، هیت‌مپ)
```

`npm run typecheck` type-checks the client code. فونت وزیرمتن داخل پروژه (`src/client/fonts`)
سرو می‌شود و در build با هش نسخه‌دار می‌شود؛ هیچ درخواستی به CDN بیرونی نمی‌رود.

## Deploy

**GitHub Pages** (works at `username.github.io/repo-name/` — all paths are relative):

1. Push this repo to GitHub (branch `main`).
2. Repo → Settings → Pages → Source: **GitHub Actions**.
3. Every push runs `.github/workflows/pages.yml`, which builds and publishes `dist/`.

**Cloudflare Pages**: connect the repo, build command `npm run build`, output directory `dist`.

**Any other static host**: upload the contents of `dist/`.

## Daily weather card (Bale bot)

`.github/workflows/daily-weather-card.yml` sends a branded morning weather card
(1080×1080 PNG, Persian digits, Vazirmatn) to a Bale (بله) channel every day at
08:00 Tehran time (04:30 UTC), using `scripts/send-daily-weather.mjs`
(Open-Meteo forecast + geocoding, SVG→PNG via `@resvg/resvg-js`). A second
09:30 Tehran slot acts as a backup: it sends only if the 08:00 run never
completed successfully that day (GitHub's scheduler can drop or delay runs).

Setup (Settings → Secrets and variables → Actions):

| Name           | Type     | Meaning                                                                                 |
| -------------- | -------- | --------------------------------------------------------------------------------------- |
| `BOT_TOKEN`    | Secret   | Bale bot token from @Bot_Father — never commit it                                       |
| `CHAT_ID`      | Secret   | Channel chat id, numeric or `@channelusername`                                          |
| `WEATHER_CITY` | Variable | City name, any language (default: `تهران`)                                              |
| `BOT_API_BASE` | Variable | API base (default `https://tapi.bale.ai/bot`; Telegram: `https://api.telegram.org/bot`) |

If `BOT_TOKEN` / `CHAT_ID` are missing the run skips politely (no red CI).
Test immediately with **Actions → Daily weather card → Run workflow** (an
optional `city` input overrides the variable for that run). Locally:
`DRY_RUN=1 BOT_TOKEN=x CHAT_ID=1 WEATHER_CITY=tehran node scripts/send-daily-weather.mjs`
writes `dist/daily-weather-card.png` without contacting the bot.

### Interactive bot (city name in chat)

The **Bot updates** workflow (`.github/workflows/bot-updates.yml`) polls the
bot's inbox every 5 minutes with `scripts/bot-updates.mjs`: any chat that sends
a city name receives that city's weather card back in the same chat, and
`/start` (or anything unrecognized) gets a short help message. Replies can lag
a few minutes — that is the cost of needing no always-on server. GitHub's
scheduler heavily throttles frequent crons, so lag can stretch to hours; for
real-time replies use the webhook worker below. Polling automatically goes
quiet once a webhook is set.

### Real-time webhook bot (Cloudflare Worker)

`workers/bot-webhook/` is a Cloudflare Worker that answers city names in ~3
seconds: it renders the same card (`scripts/weather-core.mjs`, shared with the
daily sender) with `@resvg/resvg-wasm` and replies via `sendPhoto`. It needs a
free Cloudflare account:

1. Cloudflare dashboard → **Workers & Pages → Create → Connect to Git** →
   pick this repo → root directory `workers/bot-webhook` → deploy
   (or locally: `cd workers/bot-webhook && npm install && npx wrangler deploy`).
2. Worker → **Settings → Variables and Secrets** → add secret `BOT_TOKEN`
   (the Bale bot token).
3. Open `https://havache-bot.<your-subdomain>.workers.dev/activate` once —
   it registers the Bale webhook (`/deactivate` removes it).

The worker answers `/start` with help text and any short text with that city's
weather card. `GET /` is a health check. `/subscribe <city>`, `/unsubscribe`
and `/status` manage a personal daily subscription (see below); `GET
/subscribers` (guarded by the `x-bot-token` header) serves the subscriber list
to the daily workflow.

### Noon forecast card

`.github/workflows/noon-forecast.yml` sends a 7-day forecast card (next
7 days, from tomorrow) to the channel every day at **12:00 Tehran time**
(with a 12:30 fallback slot and same-day dedup) using
`scripts/send-forecast.mjs`. The card and caption are built in
`weather-core.mjs` (`buildForecastCardSvg` / `buildForecastCaption`).

### Weather alerts

`.github/workflows/weather-alerts.yml` checks today + tomorrow at 07:00 and
20:00 Tehran time (each with a fallback slot) and posts an alert card to the
channel **only when there are alerts** — storm/thunderstorm, snow, frost
(night below zero), severe frost (≤ −5), heat (≥ 35), heavy rain (≥ 70%),
strong wind (≥ 50 km/h) or high UV (≥ 8). Same-day duplicate alert sets are
skipped via a small state cache (`scripts/send-alerts.mjs`,
`computeAlerts` in `weather-core.mjs`).

### Personal subscription (daily card for your own city)

In the bot chat: `/subscribe <city>` (or «اشتراک <city>») — every morning the
daily workflow sends that city's card to your private chat;
`/unsubscribe` («لغو اشتراک») cancels; `/status` («اشتراک من») shows the
current subscription. Requires a Cloudflare **Workers KV** namespace bound as
`SUBS` on the worker (Workers → KV → create namespace → your worker →
Settings → Bindings → add `SUBS`), then redeploy. Without the binding the bot
replies that subscriptions are not enabled yet. The daily workflow
(`scripts/send-personal-cards.mjs`) fetches the list from `GET /subscribers`
and renders one card per subscriber.

## Features

- Current conditions with an animated icon, mascot, plain-language tip, day length, 7-day rain/snow outlook
- Today's rain windows (contiguous wet hours grouped, e.g. "from 2 to 4 and from 8 to 10")
- Manual refresh button plus silent 10-minute auto-refresh while the tab is active
- Air quality (US AQI) and comparison with the 10-year average for today's date
- Details grid (humidity, wind + compass, pressure, UV, visibility, sunrise/sunset)
- 24-hour and 7-day forecasts as matching row lists, side by side on desktop, with a blue→red
  temperature color bar per row; frost and strong-wind badges; today's rain window; weekly precipitation total; best day of the week
- **My cities** (⭐ in the hero card): save up to 8 cities in your own browser; the site also reopens the last city you viewed
- **"امروز می‌شه؟"**: six quick yes / careful / no answers (umbrella, drying laundry, car wash, outdoor exercise, picnic, sunscreen) from simple rules on today's numbers — see `src/client/canIDo.ts`
- **Share as image**: the hero's share button draws a branded 1080×1440 card with Canvas and opens the phone's share sheet (or downloads a PNG on desktop)
- **Weekly energy need**: heating/cooling degree-days (bases 18° / 24°) turned into low / medium / high, in the "important info" card under the weekly forecast
- 31 provincial capitals as quick-pick cards, autocomplete search for any city
- Nationwide hottest/coldest city and a color heatmap of all 31 capitals, sorted hottest → coldest with a small current-conditions icon per city
- **Installable PWA**: add to home screen, offline shell (the last viewed data comes back from localStorage), generated app icons + OG image (no external image tools — a deterministic pixel painter in `scripts/make-icons.mjs`)
- **Historical yearly reports** (`reports.html`): pick a city and any Persian year since 1319 — monthly temperature/rain tables and charts, a 365-day temperature calendar heatmap, cumulative rainfall curve, weather-composition bar, wind rose + gust records, monthly sunshine hours, daylight length with sunny-share, record cards (longest dry spell / heat streak, first & last frost, feels-like extremes) and a tap-to-expand daily chart per month
- Share-link previews (Open Graph / Twitter cards), `robots.txt` + `sitemap.xml`
- Light/dark theme, mobile-first layout

## How data and caching work

| What                                               | Source                                                 | Cached (localStorage) |
| -------------------------------------------------- | ------------------------------------------------------ | --------------------- |
| Forecast, air quality                              | `api.open-meteo.com`, `air-quality-api.open-meteo.com` | 10 min                |
| 10-year climate average                            | `archive-api.open-meteo.com`                           | 24 h                  |
| City autocomplete                                  | `geocoding-api.open-meteo.com`                         | 10 min                |
| 31-city heatmap (one batched request)              | `api.open-meteo.com`                                   | 10 min                |
| Historical reports (recent 5-year window per city) | `archive-api.open-meteo.com`                           | 24 h                  |

The 31 provincial capitals have built-in coordinates (`src/shared/cities.ts`), so picking one needs no geocoding.
Expired cache entries are pruned on startup. If storage is unavailable the site still works, just without caching.

Open-Meteo's free tier is for non-commercial use; limits are per visitor IP, which is why browser-side calls scale well.

## Project structure

```
src/
  shared/cities.ts        # 31 provincial capitals (name, province, lat/lon, icon type)
  client/
    index.html            # page shell (RTL, Persian, ARIA)
    styles.css            # light/dark theme, layout, animations
    app.ts                # UI wiring + rendering
    api.ts                # Open-Meteo calls + data shaping (browser port of the old server routes)
    cache.ts              # localStorage TTL cache
    time.ts               # تبدیل ساعت محلی شهر به UTC و تاریخ «امروز» شهر
    faDigits.ts           # یکدست‌سازی ارقام فارسی در کل رابط
    types.ts              # shared data types
    favorites.ts          # my cities + last city (localStorage)
    canIDo.ts, energy.ts  # quick-answer rules, degree-day math
    rainWindows.ts, heatmap.ts  # rain-window grouping, heatmap ordering (pure logic)
    reports.html, reports.ts, reports.css  # historical yearly report page
    reportStats.ts        # yearly records, monthly aggregation, wind rose (pure logic)
    shareImage.ts         # Canvas share card
    weatherCodes.ts, icons.ts, cityIcons.ts, mascot.ts, windCompass.ts, aqi.ts, heatColor.ts, theme.ts
    manifest.webmanifest, robots.txt, sitemap.xml  # PWA + SEO assets
scripts/
  copy-static.mjs         # copies assets into dist/, content-hashes JS/CSS, generates sw.js
  make-icons.mjs          # deterministic PNG painter for app icons + OG image
  clean.mjs, preview.mjs
tests/                    # vitest unit tests (pure logic + localStorage behavior via happy-dom)
.github/workflows/pages.yml   # deploy to GitHub Pages
.github/workflows/ci.yml      # lint + typecheck + test + build on every push/PR
```
