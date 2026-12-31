#!/usr/bin/env bash
# بررسی اینکه آیا اجرای زمان‌بندی‌شدهٔ دیگری امروز (UTC) همین ورک‌فلو را
# اجرا کرده یا در حال اجراست؛ نتیجه در خروجی GITHUB_OUTPUT به‌صورت
# earlier=true|false نوشته می‌شود.
#
# استفاده: check-earlier-run.sh <workflow-file>
# نکته: فهرست اجراها باید با متد GET گرفته شود؛ gh api با `-f` متد را POST
# می‌کند و پاسخ 404 بی‌صدا باعث earlier=false و ارسال تکراری می‌شد.
set -euo pipefail

WF="${1:?نام فایل ورک‌فلو لازم است (مثلاً daily-weather-card.yml)}"
: "${GITHUB_OUTPUT:?GITHUB_OUTPUT تنظیم نشده است}"

SINCE="$(date -u +%Y-%m-%dT00:00:00Z)"
SELF_RUN="${GITHUB_RUN_ID:-0}"

fail() {
  echo "::error::$1"
  exit 1
}

WF_ID="$(gh api "repos/${GITHUB_REPOSITORY}/actions/workflows/${WF}" --jq .id)" ||
  fail "شناسهٔ ورک‌فلو ${WF} گرفته نشد؛ برای جلوگیری از ارسال تکراری، امروز ارسالی انجام نشد."
if ! [[ "$WF_ID" =~ ^[0-9]+$ ]]; then
  fail "شناسهٔ ورک‌فلو ${WF} نامعتبر است ('${WF_ID}')؛ برای جلوگیری از ارسال تکراری، امروز ارسالی انجام نشد."
fi

COUNT="$(gh api --method GET "repos/${GITHUB_REPOSITORY}/actions/workflows/${WF_ID}/runs" \
  -f event=schedule -f "created=>=${SINCE}" -f per_page=30 \
  --jq "[.workflow_runs[] | select(.id != ${SELF_RUN}) | select(.status != \"completed\" or .conclusion == \"success\")] | length")" ||
  fail "بررسی اجراهای قبلی ناموفق بود؛ برای جلوگیری از ارسال تکراری، امروز ارسالی انجام نشد."

case "$COUNT" in
  ''|*[!0-9]*)
    fail "شمارش اجراهای قبلی نامعتبر است ('${COUNT}')؛ برای جلوگیری از ارسال تکراری، امروز ارسالی انجام نشد."
    ;;
esac

if [ "$COUNT" -gt 0 ]; then
  echo "earlier=true" >> "$GITHUB_OUTPUT"
  echo "::notice::اجرای زمان‌بندی‌شده‌ی دیگری امروز همین کارت را فرستاده یا در حال ارسال است — از ارسال دوم صرف‌نظر شد."
else
  echo "earlier=false" >> "$GITHUB_OUTPUT"
fi
