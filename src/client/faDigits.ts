/**
 * یکدست‌سازی ارقام: همه اعداد رابط کاربری فارسی نمایش داده می‌شوند.
 * ساعت‌ها از قبل با fa-IR فارسی بودند ولی دما، درصد و میلی‌متر لاتین می‌ماندند
 * و در یک صفحه ترکیب دو نوع رقم دیده می‌شد.
 */
const DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toFaDigits(value: string): string {
  return value
    .replace(/[0-9]/g, (digit) => DIGITS[Number(digit)])
    .replace(/(?<=[۰-۹])\.(?=[۰-۹])/g, "٫");
}

/** عدد با تعداد رقم اعشار مشخص و ارقام فارسی */
export function faNum(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "—";
  return toFaDigits(value.toFixed(digits));
}

/**
 * مشاهده‌گر ارقام: هر متنی که بعد از این به صفحه اضافه یا تغییر کند یک‌بار
 * فارسی می‌شود. یک نقطه مرکزی است تا هر تابع رندر مجبور نباشد خودش تبدیل کند.
 */
export function watchPersianDigits(root: HTMLElement): MutationObserver {
  const convert = (node: Node) => {
    const text = node.nodeValue;
    if (!text || !/[0-9]/.test(text)) return;
    const next = toFaDigits(text);
    if (next !== text) node.nodeValue = next;
  };

  const walk = (element: HTMLElement) => {
    if (element.tagName === "SCRIPT" || element.tagName === "STYLE") return;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      convert(node);
      node = walker.nextNode();
    }
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") {
        convert(record.target);
        continue;
      }
      record.addedNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) convert(node);
        else if (node.nodeType === Node.ELEMENT_NODE) walk(node as HTMLElement);
      });
    }
  });

  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return observer;
}
