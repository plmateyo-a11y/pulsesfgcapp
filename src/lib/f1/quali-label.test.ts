import { describe, expect, it } from "vitest";
import { qualiLabel } from "./format";

describe("qualiLabel", () => {
  it("writes Q- by default", () => {
    expect(qualiLabel(1)).toBe("Q1");
    expect(qualiLabel(10, "q")).toBe("Q10");
  });

  it("writes P- when asked", () => {
    expect(qualiLabel(3, "p")).toBe("P3");
    expect(qualiLabel(11, "p")).toBe("P11");
  });

  it("writes -th ordinals, including the st/nd/rd exceptions", () => {
    expect(qualiLabel(1, "ordinal")).toBe("1st");
    expect(qualiLabel(2, "ordinal")).toBe("2nd");
    expect(qualiLabel(3, "ordinal")).toBe("3rd");
    expect(qualiLabel(11, "ordinal")).toBe("11th");
    expect(qualiLabel(21, "ordinal")).toBe("21st");
  });
});
