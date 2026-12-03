import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { developmentGain, DEFAULT_SETTINGS, defaultConditions, defaultDriver, dirtyAirLoss, passAdvantage, paceLoss, simulateWeekend, teamPreset, tyreLoss } from "./sim";
import { teamOf } from "./compute";

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
}
afterEach(() => vi.restoreAllMocks());

describe("simulation calibration", () => {
  it("logs 50 races on a representative rated F1 grid", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(20261118));
    const wins: Record<string, number> = {};
    const finishes: Record<string, number[]> = {};
    let dnfs = 0, poleWins = 0, topFourWins = 0, safetyCars = 0, moves = 0, finishers = 0, smallMoves = 0, overtakes = 0, noDnfs = 0, typicalStops = 0;
    const raceLog: { race: string; dnfs: number; overtakes: number }[] = [];
    for (let i = 0; i < 50; i++) {
      const race = season.races[i % season.races.length];
      const c = { ...defaultConditions(race), weather: i % 10 === 0 ? "wet" as const : "dry" as const };
      const out = simulateWeekend(season, race, c, DEFAULT_SETTINGS);
      const results = out?.r?.results ?? [];
      const diagnostics = out?.r?.diagnostics;
      if (!diagnostics) throw new Error("Missing race diagnostics");
      overtakes += diagnostics.overtakes;
      const raceDnfs = results.filter((r) => r.status === "DNF").length;
      noDnfs += Number(raceDnfs === 0);
      raceLog.push({ race: race.name, dnfs: raceDnfs, overtakes: diagnostics.overtakes });
      for (const sample of diagnostics.laps) {
        expect(sample.time).toBeGreaterThanOrEqual(c.baseLap);
        expect(Number.isFinite(sample.time)).toBe(true);
        if (sample.pit && sample.stationary <= 3) {
          expect(sample.stationary).toBeGreaterThanOrEqual(2);
          expect(sample.pitLoss).toBeGreaterThanOrEqual(17.5);
          expect(sample.pitLoss).toBeLessThanOrEqual(24.5);
        }
      }
      expect(results).toHaveLength(20);
      const winner = results[0];
      const team = teamOf(season, winner.driverId, season.races.indexOf(race) + 1) ?? "none";
      wins[team] = (wins[team] ?? 0) + 1;
      poleWins += Number(winner.grid === 1); topFourWins += Number((winner.grid ?? 99) <= 4);
      safetyCars += Number((out?.r?.safetyCars ?? 0) > 0);
      results.forEach((r, j) => {
        (finishes[r.driverId] ??= []).push(j + 1);
        if (r.status === "DNF") dnfs++;
        else { finishers++; typicalStops += Number(r.pits === 1 || r.pits === 2); const delta = Math.abs(j + 1 - (r.grid ?? j + 1)); moves += delta; smallMoves += Number(delta <= 3); }
      });
    }
    console.log("50-RACE CALIBRATION", JSON.stringify({ teamWinRate: Object.fromEntries(Object.entries(wins).map(([id, count]) => [id, count / 50])), averageFinishingPosition: Object.fromEntries(Object.entries(finishes).map(([id, positions]) => [id, +(positions.reduce((a, b) => a + b, 0) / positions.length).toFixed(2)])), dnfsPerRace: dnfs / 50, noDnfRaces: noDnfs, safetyCarRate: safetyCars / 50, poleWinRate: poleWins / 50, topFourWinRate: topFourWins / 50, meanPositionChange: moves / finishers, withinThreePositions: smallMoves / finishers, overtakesPerRace: overtakes / 50, raceLog }, null, 2));
    expect(dnfs / 50).toBeGreaterThanOrEqual(1);
    expect(dnfs / 50).toBeLessThanOrEqual(2);
    expect(safetyCars / 50).toBeGreaterThanOrEqual(0.3);
    expect(safetyCars / 50).toBeLessThanOrEqual(0.4);
    expect(poleWins / 50).toBeGreaterThanOrEqual(0.4);
    expect(poleWins / 50).toBeLessThanOrEqual(0.5);
    expect(topFourWins / 50).toBeGreaterThanOrEqual(0.75);
    expect(topFourWins / 50).toBeLessThanOrEqual(0.95);
    expect(smallMoves / finishers).toBeGreaterThan(0.75);
    expect(typicalStops / finishers).toBeGreaterThan(0.9);
    expect(noDnfs).toBeGreaterThan(3);
  });
  it("keeps car gaps near 0.36s for front runners and 2.25s to backmarkers", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    const c = defaultConditions(season.races[0]);
    season.ratings = { teams: { t: teamPreset("Dominant") }, drivers: { d: defaultDriver(90) }, form: {} };
    const front = paceLoss(season, "d", "t", 1, c, DEFAULT_SETTINGS, "race");
    season.ratings.teams.t = teamPreset("Front-runner");
    expect(paceLoss(season, "d", "t", 1, c, DEFAULT_SETTINGS, "race") - front).toBeCloseTo(0.36);
    season.ratings.teams.t = teamPreset("Backmarker");
    expect(paceLoss(season, "d", "t", 1, c, DEFAULT_SETTINGS, "race") - front).toBeCloseTo(2.25);
  });
  it("limits same-car driver gaps to 0.4s even at rating extremes", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    const c = defaultConditions(season.races[0]);
    season.ratings = { teams: { t: teamPreset("Midfield") }, drivers: { a: defaultDriver(100), b: defaultDriver(0) }, form: {} };
    expect(paceLoss(season, "b", "t", 1, c, DEFAULT_SETTINGS, "race") - paceLoss(season, "a", "t", 1, c, DEFAULT_SETTINGS, "race")).toBeCloseTo(0.4);
  });
  it.each(["soft", "medium", "hard"] as const)("uses compound-specific early wear and a late cliff for %s", (compound) => {
    const rate = tyreLoss(compound, 6, 50) - tyreLoss(compound, 5, 50);
    const bounds = { soft: [0.08, 0.15], medium: [0.05, 0.1], hard: [0.03, 0.07] }[compound];
    expect(rate).toBeGreaterThanOrEqual(bounds[0]); expect(rate).toBeLessThanOrEqual(bounds[1]);
    expect(tyreLoss(compound, 55, 50) - tyreLoss(compound, 54, 50)).toBeGreaterThan(rate * 2);
  });
  it("applies 0.3–0.8s dirty air only inside a one-second gap", () => {
    expect(dirtyAirLoss(0, 0)).toBeCloseTo(0.3);
    expect(dirtyAirLoss(0, 100)).toBeCloseTo(0.8);
    expect(dirtyAirLoss(1, 50)).toBe(0);
  });
  it("requires pace advantage to pass and makes Monaco harder than Monza", () => {
    expect(passAdvantage(30, false, 0)).toBeGreaterThanOrEqual(0.5);
    expect(passAdvantage(95, true, 1)).toBe(2.4);
    expect(passAdvantage(30, true, 0.5)).toBeLessThan(passAdvantage(30, false, 0.5));
  });
});
describe("car development", () => {
  it("no gain before first package, diminishing per package, slower for top teams", () => {
    const mid = teamPreset("Midfield");
    expect(developmentGain(mid, 4, 20).race).toBe(0);
    const a = developmentGain(mid, 5, 20).race, b = developmentGain(mid, 9, 20).race - a;
    expect(a).toBeGreaterThan(0); expect(b).toBeLessThan(a);
    const top = { ...mid, racePace: 95 };
    expect(developmentGain(top, 5, 20).race).toBeLessThan(a);
  });
});
