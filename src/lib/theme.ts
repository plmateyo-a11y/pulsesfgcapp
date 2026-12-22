export type ThemeId = "modern" | "aero" | "aero-night" | "metro" | "flat" | "depth";
export const THEMES: { id: ThemeId; name: string; blurb: string; colors: [string, string, string] }[] = [
  { id: "modern", name: "Modern", blurb: "Broadcast-style dark glass with racing red.", colors: ["#15191d", "#e8322b", "#5fd4c4"] },
  { id: "aero", name: "Frutiger Aero", blurb: "Glossy sky, bubbles and luminous glass.", colors: ["#bfe6ff", "#1aa3e8", "#5fd36b"] },
  { id: "aero-night", name: "Aero Midnight", blurb: "Frutiger Aero in deep navy: bubbles, glass, cool blue light.", colors: ["#0b1730", "#2f7fe0", "#5fd4c4"] },
  { id: "metro", name: "Frutiger Metro", blurb: "Flat colour tiles, crisp Segoe-style type and a hint of gloss: the 2000s Metro look.", colors: ["#f4f7fa", "#05a3e9", "#5fc655"] },
  { id: "flat", name: "Flat", blurb: "Solid surfaces, crisp lines, no effects.", colors: ["#f4f4f2", "#1d1d1f", "#e10600"] },
  { id: "depth", name: "3D", blurb: "Layered, lit panels with tactile buttons.", colors: ["#1a1d2b", "#ff7a2f", "#6c8cff"] },
];
export const THEME_KEY = "f1-studio-theme";
export const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);
export function readTheme(): ThemeId {
  if (typeof window === "undefined") return "modern";
  const v = localStorage.getItem(THEME_KEY);
  return isTheme(v) ? v : "modern";
}
export function applyTheme(id: ThemeId, persist = true) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.add("theme-switching");
  el.dataset.theme = id;
  el.classList.toggle("dark", id === "modern" || id === "depth" || id === "aero-night");
  // Metro brings its own colour choices, so the generic accent palette steps aside while it is active and returns afterwards.
  if (id === "metro") delete el.dataset.palette;
  else { const p = readPalette(); if (p !== "default") el.dataset.palette = p; }
  if (persist) localStorage.setItem(THEME_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
  window.dispatchEvent(new CustomEvent("f1-theme", { detail: id }));
}

export type MetroId = "orange" | "blue" | "green" | "teal" | "magenta" | "crimson";
/**
 * Frutiger Metro tile colours. `colors` is [vivid, safe]: the vivid tone paints tile edges, gloss and swatches; the safe tone is
 * dark enough to carry white button text and link text (WCAG AA, 4.5:1 or better on white). Keep in step with styles.css.
 */
export const METRO_COLORS: { id: MetroId; name: string; colors: [string, string] }[] = [
  { id: "orange", name: "Orange", colors: ["#ff9127", "#c65100"] },
  { id: "blue", name: "Blue", colors: ["#05a3e9", "#0075c9"] },
  { id: "green", name: "Green", colors: ["#5fc655", "#21843c"] },
  { id: "teal", name: "Teal", colors: ["#28c2be", "#008384"] },
  { id: "magenta", name: "Magenta", colors: ["#f040a6", "#bb167c"] },
  { id: "crimson", name: "Crimson", colors: ["#f13936", "#c21725"] },
];
export const DEFAULT_METRO: MetroId = "blue";
export const METRO_KEY = "f1-studio-metro";
export const isMetro = (v: unknown): v is MetroId => METRO_COLORS.some((c) => c.id === v);
export function readMetro(): MetroId {
  if (typeof window === "undefined") return DEFAULT_METRO;
  const v = localStorage.getItem(METRO_KEY);
  return isMetro(v) ? v : DEFAULT_METRO;
}
export function applyMetro(id: MetroId, persist = true) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.add("theme-switching");
  el.dataset.metro = id;
  if (persist) localStorage.setItem(METRO_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
  window.dispatchEvent(new CustomEvent("f1-metro", { detail: id }));
}

export type PaletteId = "default" | "red" | "ocean" | "emerald" | "sunset" | "violet" | "gold";
export const PALETTES: { id: PaletteId; name: string; colors: [string, string] }[] = [
  { id: "default", name: "Theme default", colors: ["#888888", "#bbbbbb"] },
  { id: "red", name: "Racing Red", colors: ["#e10600", "#ff8a3d"] },
  { id: "ocean", name: "Ocean", colors: ["#1e88e5", "#26c6da"] },
  { id: "emerald", name: "Emerald", colors: ["#13a35b", "#9bd84e"] },
  { id: "sunset", name: "Sunset", colors: ["#ff6a2b", "#ff3d7f"] },
  { id: "violet", name: "Violet", colors: ["#7c4dff", "#e040fb"] },
  { id: "gold", name: "Papaya Gold", colors: ["#ff9800", "#ffd54f"] },
];
export const PALETTE_KEY = "f1-studio-palette";
export const isPalette = (v: unknown): v is PaletteId => PALETTES.some((p) => p.id === v);
export function readPalette(): PaletteId {
  if (typeof window === "undefined") return "default";
  const v = localStorage.getItem(PALETTE_KEY);
  return isPalette(v) ? v : "default";
}
export function applyPalette(id: PaletteId, persist = true) {
  if (typeof document === "undefined") return;
  const el = document.documentElement;
  el.classList.add("theme-switching");
  if (id === "default" || el.dataset.theme === "metro") delete el.dataset.palette; else el.dataset.palette = id;
  if (persist) localStorage.setItem(PALETTE_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
}
