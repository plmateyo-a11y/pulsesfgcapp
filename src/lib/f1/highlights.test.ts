import { describe, expect, it } from "vitest";
import { raceHighlights } from "./highlights";
import type { Race, Result } from "./types";

const result = (driverId: string, grid: number | null, status: Result["status"] = "FIN"): Result => ({ driverId, grid, status, laps: null, time: "", fastestLap: false, pointsOverride: null, lapsLed: 0 });
const race = (results: Result[], status: Race["status"] = "completed"): Race => ({ id: "r", name: "GP", country: "GB", circuit: "", date: "", sprint: false, status, results, sprintResults: [], quali: [], notes: "" });

describe("race highlights", () => {
  it("keeps actual classification positions for the podium", () => {
    expect(raceHighlights(race([result("a", 1), result("b", 2, "DSQ"), result("c", 3), result("d", 4)])).podium.map((r) => [r.driverId, r.position])).toEqual([["a", 1], ["c", 3]]);
  });
  it("selects the finishing driver with the largest grid gain, breaking ties by finish", () => {
    expect(raceHighlights(race([result("a", 5), result("b", 6), result("c", 20, "DNF")])).mover).toEqual({ driverId: "a", position: 1, gained: 4 });
  });
  it("does not invent gains for unknown grids or drivers losing places", () => {
    expect(raceHighlights(race([result("a", null), result("b", 1)])).mover).toBeUndefined();
  });
  it("ignores cancelled race results", () => {
    expect(raceHighlights(race([result("a", 5)], "cancelled"))).toEqual({ podium: [], mover: undefined });
  });
});