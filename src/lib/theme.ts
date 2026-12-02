export type ThemeId = "modern" | "aero" | "aero-night" | "flat" | "depth";
export const THEMES: { id: ThemeId; name: string; blurb: string; colors: [string, string, string] }[] = [
  { id: "modern", name: "Modern", blurb: "Broadcast-style dark glass with racing red.", colors: ["#15191d", "#e8322b", "#5fd4c4"] },
  { id: "aero", name: "Frutiger Aero", blurb: "Glossy sky, bubbles and luminous glass.", colors: ["#bfe6ff", "#1aa3e8", "#5fd36b"] },
  { id: "aero-night", name: "Aero Midnight", blurb: "Frutiger Aero in deep navy: bubbles, glass, cool blue light.", colors: ["#0b1730", "#2f7fe0", "#5fd4c4"] },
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
  if (persist) localStorage.setItem(THEME_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
  window.dispatchEvent(new CustomEvent("f1-theme", { detail: id }));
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
  if (id === "default") delete el.dataset.palette; else el.dataset.palette = id;
  if (persist) localStorage.setItem(PALETTE_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
}
