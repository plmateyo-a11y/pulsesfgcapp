import { describe, it, expect, beforeEach } from "vitest";
import { applyPalette, applyTheme, readPalette, readTheme, THEMES } from "./theme";
describe("themes", () => {
  beforeEach(() => localStorage.clear());
  it("offers exactly the five requested themes", () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(["aero", "aero-night", "depth", "flat", "modern"]);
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
