import type { CSSProperties } from "react";
import type { Team } from "./types";

/**
 * Visual identity for a team. The vivid colour is always the team's own stored colour (so user edits are respected);
 * the gradient stops are derived from it, or taken from a known constructor's second colour, and darkened until white
 * text on them meets WCAG AA.
 */
export interface TeamIdentity { color: string; from: string; to: string; accent: string }
type RGB = [number, number, number];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Parses the colour formats the app stores: #rgb, #rrggbb, rgb() and oklch(). */
export function parseColor(input: string): RGB | null {
  const c = input.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(c);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(c);
  if (m) return [1, 2, 3].map((i) => clamp01(+m![i] / 255)) as RGB;
  m = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/.exec(c);
  if (m) {
    const L = +m[1] / (m[2] ? 100 : 1), C = +m[3], H = (+m[4] * Math.PI) / 180;
    const a = C * Math.cos(H), b = C * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s]
      .map((v) => clamp01(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) as RGB;
  }
  return null;
}

export const toHex = (rgb: RGB) => `#${rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("")}`;
export function contrastWithWhite(rgb: RGB) {
  const [r, g, b] = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
const scale = (rgb: RGB, k: number) => rgb.map((v) => v * k) as RGB;
/** Darkens a colour just enough for white text to reach `min` contrast. */
export function readableUnderWhite(rgb: RGB, min = 4.6): RGB {
  let k = 1;
  while (k > 0.05 && contrastWithWhite(scale(rgb, k)) < min) k -= 0.02;
  return scale(rgb, k);
}

/** Hue in degrees (0–360), or null for greys, silvers and whites. */
export function hueOf([r, g, b]: RGB): number | null {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.12) return null;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

interface Known { from?: string; to?: string; accent?: string; /** Only apply when the stored colour is in this hue range, so historic liveries keep their own look. */ hue?: [number, number] }
/** Second colours and accents for constructors whose identity is more than one hue. Gradient: from → to. */
const KNOWN: [RegExp, Known][] = [
  [/ferrari/i, { to: "#4a0006", accent: "#ffdd00", hue: [340, 20] }],
  [/mercedes/i, { to: "#14191b", accent: "#27f4d2", hue: [150, 200] }],
  [/red ?bull/i, { from: "#121c48", to: "#1d42c8", accent: "#e10600", hue: [195, 275] }],
  [/mclaren/i, { to: "#4a1f00", accent: "#ff8000", hue: [12, 45] }],
  [/aston/i, { to: "#032b22", accent: "#cedc00", hue: [130, 195] }],
  [/alpine/i, { to: "#06113a", accent: "#ff87bc", hue: [190, 260] }],
  [/williams/i, { to: "#006d94", accent: "#64c4ff", hue: [190, 250] }],
  [/haas/i, { from: "#3b3e42", to: "#17181a", accent: "#e10600" }],
  [/racing bulls|^rb$|visa|alphatauri/i, { to: "#0a1550", accent: "#ffffff", hue: [195, 260] }],
  [/audi|kick|stake/i, { from: "#111113", to: "#3d0b0b", accent: "#e10600" }],
  [/^sauber/i, { from: "#111113", to: "#3d0b0b", accent: "#e10600", hue: [80, 165] }],
];

const inRange = (h: number | null, [lo, hi]: [number, number]) => h != null && (lo <= hi ? h >= lo && h <= hi : h >= lo || h <= hi);

const FALLBACK: RGB = [0.22, 0.22, 0.27];
/** Colours with less contrast than this against white count as "light". */
const LIGHT_BELOW = 3;
const GRAPHITE: RGB = [0.086, 0.086, 0.118];
/** `weight` of `base`, the rest `rgb`. */
const mix = (rgb: RGB, base: RGB, weight: number) => rgb.map((v, i) => v * (1 - weight) + base[i] * weight) as RGB;

export function teamIdentity(team: Pick<Team, "color" | "constructor"> | null | undefined): TeamIdentity {
  const rgb = (team && parseColor(team.color)) || FALLBACK;
  const match = team ? KNOWN.find(([re]) => re.test(team.constructor))?.[1] : undefined;
  const known = match && (!match.hue || inRange(hueOf(rgb), match.hue)) ? match : undefined;
  // Very light colours (yellow, silver, white) go muddy if darkened until white text reads on them, so those teams get a
  // graphite card with the team colour as the bright edge and stripe instead.
  if (!known && contrastWithWhite(rgb) < LIGHT_BELOW) {
    return { color: team?.color || toHex(rgb), from: toHex(mix(rgb, GRAPHITE, 0.86)), to: toHex(mix(rgb, GRAPHITE, 0.95)), accent: team?.color ?? toHex(rgb) };
  }
  const from = readableUnderWhite(parseColor(known?.from ?? "") ?? rgb);
  const to = known?.to ? readableUnderWhite(parseColor(known.to)!) : scale(from, 0.38);
  return { color: team?.color || toHex(rgb), from: toHex(from), to: toHex(to), accent: known?.accent ?? team?.color ?? toHex(rgb) };
}

/** CSS variables consumed by the .team-* classes in styles.css. */
export function teamVars(team: Pick<Team, "color" | "constructor"> | null | undefined): CSSProperties {
  const id = teamIdentity(team);
  return { "--tc": id.color, "--tc-from": id.from, "--tc-to": id.to, "--tc-accent": id.accent } as CSSProperties;
}

/** Two letters for the logo placeholder: "Red Bull" → RB, "Ferrari" → FE. */
export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, "").split(" ").filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
