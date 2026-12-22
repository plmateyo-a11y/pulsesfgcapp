import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyMetro, applyPalette, applyTheme, DEFAULT_METRO, METRO_COLORS, readMetro, readPalette, readTheme, THEMES } from "./theme";
describe("themes", () => {
  beforeEach(() => {
    localStorage.clear();
    const el = document.documentElement;
    delete el.dataset.palette; delete el.dataset.metro; el.dataset.theme = "modern"; el.classList.add("dark");
  });
  it("offers the six themes, including Frutiger Metro", () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(["aero", "aero-night", "depth", "flat", "metro", "modern"]);
    expect(THEMES.find((t) => t.id === "metro")!.name).toBe("Frutiger Metro");
  });
  it("persists the chosen theme and falls back to modern", () => {
    expect(readTheme()).toBe("modern");
    applyTheme("aero");
    expect(readTheme()).toBe("aero");
    expect(document.documentElement.dataset.theme).toBe("aero");
    localStorage.setItem("f1-studio-theme", "bogus");
    expect(readTheme()).toBe("modern");
  });
  it("persists the colour palette independently of the theme", () => {
    expect(readPalette()).toBe("default");
    applyPalette("ocean");
    expect(readPalette()).toBe("ocean");
    expect(document.documentElement.dataset.palette).toBe("ocean");
    applyPalette("default");
    expect(document.documentElement.dataset.palette).toBeUndefined();
  });
});

describe("Frutiger Metro", () => {
  beforeEach(() => {
    localStorage.clear();
    const el = document.documentElement;
    delete el.dataset.palette; delete el.dataset.metro; el.dataset.theme = "modern"; el.classList.add("dark");
  });
  const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

  it("is a light theme: it removes the dark class and puts it back on leaving", () => {
    applyTheme("metro");
    expect(document.documentElement.dataset.theme).toBe("metro");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    applyTheme("modern");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("offers a few colours, orange, blue and green among them, defaulting to blue", () => {
    const ids = METRO_COLORS.map((c) => c.id);
    expect(ids.length).toBeGreaterThanOrEqual(3);
    expect(ids).toEqual(expect.arrayContaining(["orange", "blue", "green"]));
    expect(DEFAULT_METRO).toBe("blue");
    expect(new Set(METRO_COLORS.flatMap((c) => c.colors)).size).toBe(METRO_COLORS.length * 2);
  });

  it("remembers the chosen colour independently of the theme, and ignores junk", () => {
    expect(readMetro()).toBe("blue");
    applyMetro("orange");
    expect(readMetro()).toBe("orange");
    expect(document.documentElement.dataset.metro).toBe("orange");
    applyTheme("modern");
    expect(readMetro()).toBe("orange");
    localStorage.setItem("f1-studio-metro", "plaid");
    expect(readMetro()).toBe("blue");
    applyMetro("green", false);
    expect(localStorage.getItem("f1-studio-metro")).toBe("plaid");
  });

  it("steps the generic accent palette aside while Metro is on, and brings it back afterwards", () => {
    applyPalette("ocean");
    expect(document.documentElement.dataset.palette).toBe("ocean");
    applyTheme("metro");
    expect(document.documentElement.dataset.palette).toBeUndefined();
    applyPalette("sunset");
    expect(document.documentElement.dataset.palette).toBeUndefined();
    expect(readPalette()).toBe("sunset"); // still remembered
    applyTheme("flat");
    expect(document.documentElement.dataset.palette).toBe("sunset");
    applyTheme("metro"); applyPalette("default"); applyTheme("modern");
    expect(document.documentElement.dataset.palette).toBeUndefined();
  });

  /** Relative luminance and contrast from hex, to hold every colour to WCAG AA. */
  const lum = (hex: string) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

  it("keeps text readable: white on every safe tone, and dark text on every vivid tile", () => {
    METRO_COLORS.forEach((c) => {
      expect(contrast("#ffffff", c.colors[1]), `${c.id} safe tone with white text`).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#14171a", c.colors[0]), `${c.id} vivid tile with dark text`).toBeGreaterThanOrEqual(4.5);
    });
  });

  /** oklch → sRGB hex, so the CSS values can be checked against the swatches the settings page shows. */
  const oklchHex = (L: number, C: number, H: number) => {
    const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    return lin.map((v) => Math.round(Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) * 255));
  };
  const near = (rgb: number[], hex: string) => [1, 3, 5].every((i, k) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - rgb[k]) <= 2);

  it("has a CSS rule for every colour, and the CSS matches the swatches in the settings", () => {
    METRO_COLORS.forEach((c) => {
      const m = css.match(new RegExp(`html\\[data-theme="metro"\\]\\[data-metro="${c.id}"\\] \\{ --metro: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\); --metro-vivid: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\); \\}`));
      expect(m, `CSS rule for ${c.id}`).toBeTruthy();
      const n = m!.slice(1).map(Number);
      expect(near(oklchHex(n[3], n[4], n[5]), c.colors[0]), `${c.id} vivid`).toBe(true);
      expect(near(oklchHex(n[0], n[1], n[2]), c.colors[1]), `${c.id} safe`).toBe(true);
    });
  });

  it("is styled as flat tiles that win over a generic palette, and the page-load script knows the theme", () => {
    expect(css).toContain('html[data-theme="metro"] {');
    expect(css).toMatch(/html\[data-theme="metro"\] \.panel \{[^}]*border-radius: 2px/);
    expect(css).toMatch(/html\[data-theme="metro"\] \.btn-primary \{[^}]*background: var\(--metro\)/);
    const root = readFileSync(resolve(process.cwd(), "src/routes/__root.tsx"), "utf8");
    expect(root).toContain('t==="metro"');
    expect(root).toContain("f1-studio-metro");
  });
});
