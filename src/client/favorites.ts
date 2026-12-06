import type { GeocodeSuggestion } from "./types.js";

/**
 * "My cities" and "last viewed city", stored only in the visitor's own
 * browser (localStorage) — no account, no server. Every access is wrapped
 * in try/catch because storage can be disabled or full.
 */
const FAVORITES_KEY = "havache:favorites";
const LAST_KEY = "havache:last";
export const MAX_FAVORITES = 8;

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable — favorites just won't persist
  }
}

function isValidLocation(v: unknown): v is GeocodeSuggestion {
  const l = v as GeocodeSuggestion | null;
  return (
    !!l &&
    typeof l.name === "string" &&
    typeof l.latitude === "number" &&
    typeof l.longitude === "number" &&
    typeof l.timezone === "string"
  );
}

const sameSpot = (a: GeocodeSuggestion, b: GeocodeSuggestion) =>
  Math.abs(a.latitude - b.latitude) < 0.02 && Math.abs(a.longitude - b.longitude) < 0.02;

export function loadFavorites(): GeocodeSuggestion[] {
  const list = read(FAVORITES_KEY);
  return Array.isArray(list) ? list.filter(isValidLocation) : [];
}

export function isFavorite(loc: GeocodeSuggestion): boolean {
  return loadFavorites().some((f) => sameSpot(f, loc));
}

/** Adds or removes the city; returns true if it is a favorite afterwards. */
export function toggleFavorite(loc: GeocodeSuggestion): boolean {
  const favorites = loadFavorites();
  const index = favorites.findIndex((f) => sameSpot(f, loc));
  if (index >= 0) {
    favorites.splice(index, 1);
    write(FAVORITES_KEY, favorites);
    return false;
  }
  favorites.push(loc);
  while (favorites.length > MAX_FAVORITES) favorites.shift();
  write(FAVORITES_KEY, favorites);
  return true;
}

export function removeFavorite(loc: GeocodeSuggestion): void {
  write(
    FAVORITES_KEY,
    loadFavorites().filter((f) => !sameSpot(f, loc))
  );
}

export function loadLastLocation(): GeocodeSuggestion | null {
  const last = read(LAST_KEY);
  return isValidLocation(last) ? last : null;
}

export function saveLastLocation(loc: GeocodeSuggestion): void {
  write(LAST_KEY, loc);
}
