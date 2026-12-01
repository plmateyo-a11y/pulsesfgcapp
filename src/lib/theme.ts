export type ThemeId = "modern" | "aero" | "flat" | "depth";
export const THEMES: { id: ThemeId; name: string; blurb: string; colors: [string, string, string] }[] = [
  { id: "modern", name: "Modern", blurb: "Broadcast-style dark glass with racing red.", colors: ["#15191d", "#e8322b", "#5fd4c4"] },
  { id: "aero", name: "Frutiger Aero", blurb: "Glossy sky, bubbles and luminous glass.", colors: ["#bfe6ff", "#1aa3e8", "#5fd36b"] },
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
  el.classList.toggle("dark", id === "modern" || id === "depth");
  if (persist) localStorage.setItem(THEME_KEY, id);
  window.setTimeout(() => el.classList.remove("theme-switching"), 400);
  window.dispatchEvent(new CustomEvent("f1-theme", { detail: id }));
}
