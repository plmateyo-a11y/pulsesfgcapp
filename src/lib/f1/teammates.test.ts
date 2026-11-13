import { describe, it, expect } from "vitest";
import { teammateDuels } from "./teammates";
import { build2006 } from "./seed";

describe("teammateDuels", () => {
  it("counts every completed race once per teammate pair", () => {
    const s = build2006();
    const done = s.races.filter((r) => r.status === "completed").length;
    const duels = teammateDuels(s);
    expect(duels.length).toBeGreaterThan(0);
    duels.forEach((d) => { expect(d.race[0] + d.race[1]).toBe(d.races); expect(d.races).toBeLessThanOrEqual(done); });
  });
});
