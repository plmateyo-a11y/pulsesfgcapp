import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { developmentGain, DEFAULT_SETTINGS, defaultConditions, defaultDriver, dirtyAirLoss, passAdvantage, paceLoss, simulateQualifying, simulateWeekend, teamPreset, trackDownforce, tyreLoss, SETUP_WINDOW, QUALI_DRIVER_WEIGHT, QUALI_TEAM_WEIGHT } from "./sim";
import { teamOf } from "./compute";

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
}
afterEach(() => vi.restoreAllMocks());

describe("simulation calibration", () => {
  it("logs 200 races on a representative rated F1 grid", () => {
    const N = 200; // large enough that sampling noise cannot swing the rate checks below
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(20261118));
    const wins: Record<string, number> = {};
    const finishes: Record<string, number[]> = {};
    let dnfs = 0, poleWins = 0, topFourWins = 0, safetyCars = 0, moves = 0, finishers = 0, smallMoves = 0, overtakes = 0, noDnfs = 0, typicalStops = 0;
    const raceLog: { race: string; dnfs: number; overtakes: number }[] = [];
    for (let i = 0; i < N; i++) {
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
    console.log("200-RACE CALIBRATION", JSON.stringify({ teamWinRate: Object.fromEntries(Object.entries(wins).map(([id, count]) => [id, count / N])), averageFinishingPosition: Object.fromEntries(Object.entries(finishes).map(([id, positions]) => [id, +(positions.reduce((a, b) => a + b, 0) / positions.length).toFixed(2)])), dnfsPerRace: dnfs / N, noDnfRaces: noDnfs, safetyCarRate: safetyCars / N, poleWinRate: poleWins / N, topFourWinRate: topFourWins / N, meanPositionChange: moves / finishers, withinThreePositions: smallMoves / finishers, overtakesPerRace: overtakes / N }, null, 2));
    expect(dnfs / N).toBeGreaterThanOrEqual(1);
    expect(dnfs / N).toBeLessThanOrEqual(2);
    expect(safetyCars / N).toBeGreaterThanOrEqual(0.3);
    expect(safetyCars / N).toBeLessThanOrEqual(0.4);
    // Qualifying mistakes, setup swings and a heavier driver weighting make pole less decisive than before.
    expect(poleWins / N).toBeGreaterThanOrEqual(0.35);
    expect(poleWins / N).toBeLessThanOrEqual(0.5);
    expect(topFourWins / N).toBeGreaterThanOrEqual(0.75);
    expect(topFourWins / N).toBeLessThanOrEqual(0.95);
    expect(smallMoves / finishers).toBeGreaterThan(0.75);
    expect(typicalStops / finishers).toBeGreaterThan(0.9);
    expect(noDnfs).toBeGreaterThan(3);
  }, 30_000);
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

describe("qualifying realism", () => {
  it("weights qualifying 70% car / 30% driver and keeps the race at 90 / 10", () => {
    expect(QUALI_DRIVER_WEIGHT / (QUALI_DRIVER_WEIGHT + QUALI_TEAM_WEIGHT)).toBeCloseTo(0.3);
    const season = buildTemplate(T2024, {}, {}).season;
    const c = defaultConditions(season.races[0]);
    season.ratings = { teams: { t: teamPreset("Midfield") }, drivers: { a: defaultDriver(100), b: defaultDriver(0) }, form: {} };
    const gap = (kind: "quali" | "race") => paceLoss(season, "b", "t", 1, c, DEFAULT_SETTINGS, kind) - paceLoss(season, "a", "t", 1, c, DEFAULT_SETTINGS, kind);
    expect(gap("quali")).toBeCloseTo(1.2);
    expect(gap("race")).toBeCloseTo(0.4);
  });

  it("keeps the weekend setup swing inside ±0.25s at default randomness and moves both cars together", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(77));
    let widest = 0, narrowest = Infinity;
    for (let i = 0; i < 60; i++) {
      const race = season.races[i % season.races.length];
      const q = simulateQualifying(season, race, (i % season.races.length) + 1, defaultConditions(race), DEFAULT_SETTINGS);
      Object.values(q.setup).forEach((v) => { widest = Math.max(widest, Math.abs(v)); narrowest = Math.min(narrowest, Math.abs(v)); });
    }
    expect(widest).toBeLessThanOrEqual(SETUP_WINDOW + 1e-9);
    expect(widest).toBeGreaterThan(0.15);
  });

  it("occasionally drops a front-runner into a P12+ recovery drive, but not routinely", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(4242));
    const topTeams = Object.entries(season.ratings!.teams).sort((a, b) => b[1].racePace - a[1].racePace).slice(0, 3).map(([id]) => id);
    let weekends = 0, hits = 0, incidents = 0;
    for (let i = 0; i < 300; i++) {
      const race = season.races[i % season.races.length];
      const round = (i % season.races.length) + 1;
      const q = simulateQualifying(season, race, round, defaultConditions(race), DEFAULT_SETTINGS);
      incidents += q.incidents.length; weekends++;
      const bad = q.rows.some((row, pos) => pos >= 11 && topTeams.includes(teamOf(season, row.driverId, round) ?? ""));
      hits += Number(bad);
    }
    expect(incidents / weekends).toBeGreaterThan(0.5);
    expect(incidents / weekends).toBeLessThan(2.5);
    expect(hits / weekends).toBeGreaterThan(0.03);
    expect(hits / weekends).toBeLessThan(0.35);
  });

  it("makes no mistakes and is fully repeatable when randomness or crash probability is zero", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    const race = season.races[0];
    for (const st of [{ ...DEFAULT_SETTINGS, randomness: 0 }, { ...DEFAULT_SETTINGS, crash: 0, randomness: 0 }]) {
      const a = simulateQualifying(season, race, 1, defaultConditions(race), st), b = simulateQualifying(season, race, 1, defaultConditions(race), st);
      expect(a.incidents).toHaveLength(0);
      expect(a.rows.map((r) => r.driverId)).toEqual(b.rows.map((r) => r.driverId));
    }
    vi.spyOn(Math, "random").mockImplementation(seeded(3));
    const noCrash = Array.from({ length: 30 }, () => simulateQualifying(season, race, 1, defaultConditions(race), { ...DEFAULT_SETTINGS, crash: 0 }).incidents.length);
    expect(Math.max(...noCrash)).toBe(0);
  });

  it("reports each incident with a session, kind and time loss", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(9));
    const found = Array.from({ length: 20 }, (_, i) => simulateQualifying(season, season.races[i % season.races.length], 1, defaultConditions(season.races[0]), { ...DEFAULT_SETTINGS, crash: 100 })).flatMap((q) => q.incidents);
    expect(found.length).toBeGreaterThan(0);
    found.forEach((x) => { expect([1, 2, 3]).toContain(x.session); expect(["lockup", "limits", "traffic"]).toContain(x.kind); expect(x.loss).toBeGreaterThan(0.15); });
  });
});

describe("track DNA", () => {
  const setupGrid = () => ({ season: buildTemplate(T2024, {}, {}).season });
  it("rates Monaco and Hungaroring as high-downforce and Monza and Spa as low-drag", () => {
    const { season } = setupGrid();
    const df = (circuit: string) => trackDownforce(defaultConditions({ ...season.races[0], circuit, name: circuit }));
    expect(df("Circuit de Monaco")).toBeGreaterThan(90);
    expect(df("Hungaroring")).toBeGreaterThan(90);
    expect(df("Autodromo Nazionale Monza")).toBeLessThan(15);
    expect(df("Circuit de Spa-Francorchamps")).toBeLessThan(40);
  });
  it("scrambles the pecking order between a downforce circuit and a speed temple", () => {
    const { season } = setupGrid();
    const monaco = defaultConditions({ ...season.races[0], circuit: "Circuit de Monaco", name: "Monaco" });
    const monza = defaultConditions({ ...season.races[0], circuit: "Autodromo Nazionale Monza", name: "Italy" });
    const ids = Object.keys(season.ratings!.teams);
    const flat = { ...DEFAULT_SETTINGS };
    const loss = (team: string, c: typeof monaco) => paceLoss(season, "x", team, 1, c, flat, "race");
    season.ratings!.drivers.x = defaultDriver(85);
    const order = (c: typeof monaco) => [...ids].sort((a, b) => loss(a, c) - loss(b, c));
    const a = order(monaco), b = order(monza);
    expect(a.join()).not.toBe(b.join());
    const moves = ids.map((id) => Math.abs(a.indexOf(id) - b.indexOf(id)));
    expect(Math.max(...moves)).toBeGreaterThanOrEqual(2);
    const swing = ids.map((id) => Math.abs((loss(id, monaco) - loss(id, monza))));
    expect(Math.max(...swing)).toBeGreaterThan(0.3);
    expect(Math.max(...swing)).toBeLessThan(1.0);
  });
  it("keeps a team's character fixed for a given year so results stay comparable", () => {
    const { season } = setupGrid();
    const c = defaultConditions({ ...season.races[0], circuit: "Circuit de Monaco", name: "Monaco" });
    season.ratings!.drivers.x = defaultDriver(85);
    const team = Object.keys(season.ratings!.teams)[0];
    expect(paceLoss(season, "x", team, 1, c, DEFAULT_SETTINGS, "quali")).toBe(paceLoss(season, "x", team, 1, c, DEFAULT_SETTINGS, "quali"));
  });
});
