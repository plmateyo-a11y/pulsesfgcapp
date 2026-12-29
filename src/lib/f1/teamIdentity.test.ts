import { describe, expect, it } from "vitest";
import { LIBRARY, buildTemplate } from "./library";
import { contrastWithWhite, hueOf, initials, parseColor, readableUnderWhite, teamIdentity, teamVars, toHex } from "./teamIdentity";

const t = (constructor: string, color: string) => ({ constructor, color });

describe("team colours", () => {
  it("reads the colour formats the app stores", () => {
    expect(toHex(parseColor("#f00")!)).toBe("#ff0000");
    expect(toHex(parseColor("#1a2B3c")!)).toBe("#1a2b3c");
    expect(toHex(parseColor("rgb(255, 128, 0)")!)).toBe("#ff8000");
    expect(toHex(parseColor("oklch(0.6 0.23 27)")!)).toMatch(/^#[de]/);
    expect(parseColor("papaya")).toBeNull();
  });

  it("keeps white text readable on every team gradient in the whole season library", () => {
    let checked = 0;
    for (const template of LIBRARY) {
      for (const team of buildTemplate(template, {}, {}).teams) {
        const id = teamIdentity(team);
        for (const stop of [id.from, id.to]) expect(contrastWithWhite(parseColor(stop)!), `${template.year} ${team.constructor} ${stop}`).toBeGreaterThanOrEqual(4.5);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("darkens only as much as needed", () => {
    const navy = parseColor("#10204a")!;
    expect(readableUnderWhite(navy)).toEqual(navy);
    expect(contrastWithWhite(readableUnderWhite(parseColor("#ffffff")!))).toBeGreaterThanOrEqual(4.5);
  });

  it("gives modern liveries their second colour, but leaves historic ones alone", () => {
    expect(teamIdentity(t("McLaren", "#ff8000")).accent).toBe("#ff8000");
    expect(teamIdentity(t("McLaren", "#ff8000")).to).toBe(toHex(readableUnderWhite(parseColor("#4a1f00")!)));
    const silver = teamIdentity(t("McLaren", "#c0c0c8"));
    expect(silver.accent).toBe("#c0c0c8");
    expect(hueOf(parseColor(silver.to)!)).toBeNull(); // still a grey, not orange
    expect(teamIdentity(t("Ferrari", "#dc0000")).accent).toBe("#ffdd00");
    expect(teamIdentity(t("Red Bull", "#1e2a6e")).accent).toBe("#e10600");
    expect(teamIdentity(t("Haas", "#ffffff")).accent).toBe("#e10600");
    expect(teamIdentity(t("BMW Sauber", "#2060c0")).accent).toBe("#2060c0");
  });

  it("respects a colour the user has changed, and copes with a missing team", () => {
    expect(teamVars(t("Ferrari", "#0044ff"))).toMatchObject({ "--tc": "#0044ff", "--tc-accent": "#0044ff" });
    expect(teamVars(undefined)).toHaveProperty("--tc-from");
  });

  it("makes short monograms for the logo placeholder", () => {
    expect([initials("Red Bull"), initials("Ferrari"), initials("BMW Sauber"), initials("")]).toEqual(["RB", "FE", "BS", "?"]);
  });

  it("gives very light team colours a graphite card with the colour as the accent, rather than a muddy darkened tone", () => {
    for (const [name, color] of [["Renault", "#ffd800"], ["Honda", "#ffffff"], ["Super Aguri", "#e8e8ee"]] as const) {
      const id = teamIdentity(t(name, color));
      expect(id.accent, name).toBe(color);
      const [r, g, b] = parseColor(id.from)!;
      expect(Math.max(r, g, b), `${name} card is dark`).toBeLessThan(0.3);
      expect(contrastWithWhite(parseColor(id.from)!)).toBeGreaterThanOrEqual(9);
    }
    // Mid and dark colours keep their own gradient.
    const red = teamIdentity(t("Toyota", "#dc2a2a"));
    expect(red.accent).toBe("#dc2a2a");
    expect(Math.max(...parseColor(red.from)!)).toBeGreaterThan(0.5);
  });
});
