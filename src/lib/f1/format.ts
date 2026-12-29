import f1FontUrl from "@/assets/fonts/Formula1-Bold.ttf";
import { flagAssetUrl } from "./flags";
import type { Status } from "./types";

export function flag(code: string): string {
  const c = (code || "").toUpperCase();
  if (c.length !== 2) return "🏁";
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** Local, offline flag image for a country code. Returns the generic placeholder for an unrecognised code, never a broken image. */
export function flagUrl(code: string): string | null {
  return flagAssetUrl(code);
}

const flagCache = new Map<string, Promise<string>>();
/** Fetch a flag as a data URL so it can be embedded in exported graphics. */
export function flagDataUrl(code: string): Promise<string> {
  const url = flagUrl(code);
  if (!url) return Promise.resolve("");
  if (!flagCache.has(url))
    flagCache.set(url, fetch(url).then((r) => r.text()).then(addViewBox).then(svgToDataUrl).catch(() => (code.toUpperCase() === "EU" ? svgToDataUrl(EU_FLAG) : "")));
  return flagCache.get(url)!;
}

const EU_FLAG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 810 540"><rect width="810" height="540" fill="#039"/>${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<circle cx="${405 + 180 * Math.sin(a)}" cy="${270 - 180 * Math.cos(a)}" r="22" fill="#fc0"/>`; }).join("")}</svg>`;
export const svgToDataUrl = (t: string) => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(t)))}`;

function addViewBox(svg: string): string {
  if (/viewBox=/.test(svg.slice(0, 400))) return svg;
  const m = svg.match(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/);
  return m ? svg.replace("<svg", `<svg viewBox="0 0 ${m[1]} ${m[2]}"`) : svg;
}

let fontCss: Promise<string> | null = null;
/** Google Fonts CSS with font files inlined as data URLs, for embedding in exported graphics. */
export const F1_FONT = "Formula1 Bold";
export const F1_FONT_URL = f1FontUrl;
export const F1_FONT_CSS = `@font-face{font-family:"${F1_FONT}";src:url(${f1FontUrl}) format("truetype");font-weight:100 900;font-display:swap;}`;
export function embeddedFontCss(): Promise<string> {
  fontCss ??= (async () => {
    const href = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].find((l) => l.href.includes("fonts.googleapis.com"))?.href;
    if (!href) return "";
    let css = await (await fetch(href)).text();
    const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
    await Promise.all(urls.map(async (u) => {
      const blob = await (await fetch(u)).blob();
      const data = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
      css = css.split(u).join(data);
    }));
    try {
      const blob = await (await fetch(F1_FONT_URL)).blob();
      const data = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
      css += `@font-face{font-family:"${F1_FONT}";src:url(${data}) format("truetype");font-weight:100 900;}`;
    } catch { /* ignore */ }
    return css;
  })().catch(() => "");
  return fontCss;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** How a qualifying position is written in graphics. */
export type QualiFormat = "q" | "p" | "ordinal";

/** Qualifying position written the way the user picked: Q3, P3 or 3rd. */
export function qualiLabel(pos: number, f: QualiFormat = "q"): string {
  return f === "p" ? `P${pos}` : f === "ordinal" ? ordinal(pos) : `Q${pos}`;
}

export function resultClass(pos: number | null, status: Status, points = 0): string {
  if (status === "DNF") return "res-dnf";
  if (status === "DNS") return "res-dns";
  if (status === "DSQ") return "res-dsq";
  if (status === "NC") return "res-out";
  if (pos === 1) return "res-win";
  if (pos === 2) return "res-p2";
  if (pos === 3) return "res-podium";
  if (points > 0) return "res-points";
  return "";
}

export function resultLabel(pos: number | null, status: Status): string {
  if (status !== "FIN") return status;
  return pos ? `P${pos}` : "—";
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
export const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
export const fmt1 = (n: number | null) => (n == null || !isFinite(n) ? "—" : n.toFixed(2));
export const uid = () => Math.random().toString(36).slice(2, 10);

export function downloadFile(name: string, content: string | Blob, type = "application/json") {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}
