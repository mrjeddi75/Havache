const STORAGE_KEY = "havache-theme";

type Theme = "light" | "dark";

function systemPrefersDark(): boolean {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Storage can be disabled or throw (private mode) — theme must survive without it. */
function readStoredTheme(): Theme | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) as Theme | null;
  } catch {
    return null;
  }
}

function storeTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // storage unavailable — the theme just won't persist
  }
}

export function initTheme(): void {
  const saved = readStoredTheme();
  const theme: Theme = saved ?? (systemPrefersDark() ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

export function toggleTheme(): void {
  const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const next: Theme = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  storeTheme(next);
}
