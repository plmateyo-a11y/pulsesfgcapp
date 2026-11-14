import { describe, expect, it } from "vitest";
import { build2006 } from "./seed";
import { forkLab, labRows, runLab } from "./lab";
import { DEFAULT_SETTINGS } from "./sim";

describe("Race Lab", () => {
  it("does not change existing results, ratings, or upgrades", () => {
    const season = build2006();
    const before = structuredClone(season);
    const attempt = runLab(season, season.races[0].id, "equal", "wet");
    expect(attempt?.race.results.length).toBeGreaterThan(0);
    expect(season).toEqual(before);
  });
  it("reverses a qualifying grid and keeps results synced to it", () => {
    const season = build2006();
    const st = { ...DEFAULT_SETTINGS, randomness: 0, crash: 0, reliability: 0 };
    const normal = runLab(season, season.races[0].id, "normal", "dry", st);
    const reverse = runLab(season, season.races[0].id, "reverse", "dry", st);
    expect(reverse?.race.quali.map((q) => q.driverId)).toEqual(normal?.race.quali.map((q) => q.driverId).reverse());
    expect(reverse?.race.results.find((r) => r.driverId === normal?.race.quali[0].driverId)?.grid).toBe(normal?.race.quali.length);
  });
  it("saves the selected result only into an independent season copy", () => {
    const season = build2006();
    const before = structuredClone(season);
    const output = runLab(season, season.races[0].id, "chaos", "mixed");
    if (!output) throw new Error("Missing attempt");
    const attempt = { ...output, id: "attempt" };
    const copy = forkLab(season, attempt, "fork");
    expect(copy.id).toBe("fork");
    expect(copy.races[0]).toEqual(attempt.race);
    expect(copy.races[1]).toEqual(season.races[1]);
    copy.races[0].results = [];
    expect(season).toEqual(before);
    expect(attempt.race.results.length).toBeGreaterThan(0);
  });
  it("counts wins and podiums only for finishers", () => {
    const season = build2006();
    const output = runLab(season, season.races[0].id, "normal", "dry");
    if (!output) throw new Error("Missing attempt");
    output.race.results = season.races[0].results.slice(0, 2).map((r) => ({ ...r, status: "DNF" as const }));
    const rows = labRows([{ ...output, id: "a" }, { ...output, id: "b" }]);
    expect(rows[0]).toMatchObject({ starts: 2, wins: 0, podiums: 0, dnfs: 2 });
  });
  it("rejects cancelled rounds", () => {
    const season = build2006(); season.races[0].status = "cancelled";
    expect(runLab(season, season.races[0].id, "normal", "dry")).toBeNull();
  });
});