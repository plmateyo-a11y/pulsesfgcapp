import { describe, it, expect, beforeEach } from "vitest";
import { applyTheme, readTheme, THEMES } from "./theme";
describe("themes", () => {
  beforeEach(() => localStorage.clear());
  it("offers exactly the four requested themes", () => {
    expect(THEMES.map((t) => t.id).sort()).toEqual(["aero", "depth", "flat", "modern"]);
  });
  it("persists the chosen theme and falls back to modern", () => {
    expect(readTheme()).toBe("modern");
    applyTheme("aero");
    expect(readTheme()).toBe("aero");
    expect(document.documentElement.dataset.theme).toBe("aero");
    localStorage.setItem("f1-studio-theme", "bogus");
    expect(readTheme()).toBe("modern");
  });
});
