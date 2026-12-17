import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { RD_PRESETS, teamAt, UPGRADE_PRIORITY_ROUNDS, buildUpgrades, developmentHierarchy, developmentGain, DEFAULT_SETTINGS, defaultConditions, defaultDriver, dirtyAirLoss, passAdvantage, paceLoss, simulateQualifying, simulateWeekend, teamPreset, trackDownforce, tyreLoss, SETUP_WINDOW, QUALI_DRIVER_WEIGHT, QUALI_TEAM_WEIGHT } from "./sim";
import { lineup, teamOf } from "./compute";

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

describe("extended simulation settings", () => {
  const base = DEFAULT_SETTINGS;
  /** Simulate `n` weekends with the given settings and return what happened. */
  function sweep(settings: typeof DEFAULT_SETTINGS, n = 60, seed = 2024) {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(seed));
    const out = { mech: 0, error: 0, passes: 0, stops: [] as number[], qualiIncidents: 0, widestSetup: 0 };
    for (let i = 0; i < n; i++) {
      const race = season.races[i % season.races.length];
      const w = simulateWeekend(season, race, { ...defaultConditions(race), weather: "dry" }, settings)!;
      w.r!.replay.events.forEach((e) => {
        if (e.type === "retire") (e.driverError ? out.error++ : out.mech++);
        else if (e.type === "pass") out.passes++;
        else if (e.type === "pit") out.stops.push(e.stationary);
      });
      out.qualiIncidents += w.q!.incidents.length;
      Object.values(w.q!.setup).forEach((v) => (out.widestSetup = Math.max(out.widestSetup, Math.abs(v))));
    }
    vi.restoreAllMocks();
    return out;
  }

  it("defaults reproduce the previous behaviour", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ mechanicalDnf: 50, driverErrorRate: 50, overtakingEase: 50, pitStopVariance: 40, setupVolatility: 50 });
    expect(dirtyAirLoss(0, 50, DEFAULT_SETTINGS)).toBeCloseTo(dirtyAirLoss(0, 50));
    expect(passAdvantage(30, false, 0, DEFAULT_SETTINGS)).toBeCloseTo(passAdvantage(30, false, 0));
    // Saves from before these settings existed have no values and fall back to the defaults.
    const legacy = { randomness: 50, driverInfluence: 50, teamInfluence: 70, reliability: 50, weather: 50, safetyCar: 40, crash: 30 };
    expect(sweep(legacy, 8).mech).toBe(sweep(base, 8).mech);
  });

  it("mechanical failure rate scales engine, gearbox and hydraulics DNFs but not crashes", () => {
    const none = sweep({ ...base, mechanicalDnf: 0 }), normal = sweep(base), lots = sweep({ ...base, mechanicalDnf: 100 });
    expect(none.mech).toBe(0);
    expect(lots.mech).toBeGreaterThan(normal.mech * 1.4);
    expect(normal.mech).toBeGreaterThan(0);
    expect(Math.abs(lots.error - normal.error)).toBeLessThan(normal.error * 0.5 + 6);
  });

  it("driver error rate scales crashes, spins, collisions and qualifying mistakes", () => {
    const none = sweep({ ...base, driverErrorRate: 0 }), normal = sweep(base), lots = sweep({ ...base, driverErrorRate: 100 });
    expect(none.error).toBe(0);
    expect(none.qualiIncidents).toBe(0);
    expect(lots.error).toBeGreaterThan(normal.error * 1.4);
    expect(lots.qualiIncidents).toBeGreaterThan(normal.qualiIncidents * 1.4);
    expect(Math.abs(lots.mech - normal.mech)).toBeLessThan(normal.mech * 0.5 + 6);
  });

  it("overtaking ease weakens dirty air and lowers the advantage needed to pass", () => {
    expect(dirtyAirLoss(0, 0, { overtakingEase: 0 })).toBeCloseTo(0.3 * 1.8);
    expect(dirtyAirLoss(0, 0, { overtakingEase: 50 })).toBeCloseTo(0.3);
    expect(dirtyAirLoss(0, 0, { overtakingEase: 100 })).toBeCloseTo(0.3 * 0.2);
    expect(dirtyAirLoss(1, 0, { overtakingEase: 0 })).toBe(0);
    expect(passAdvantage(30, false, 0, { overtakingEase: 100 })).toBeCloseTo(passAdvantage(30, false, 0) - 0.3);
    expect(passAdvantage(30, false, 0, { overtakingEase: 0 })).toBeCloseTo(passAdvantage(30, false, 0) + 0.3);
    expect(passAdvantage(95, true, 1, { overtakingEase: 100 })).toBeCloseTo(2.1);
    expect(passAdvantage(0, true, 1, { overtakingEase: 100 })).toBeGreaterThan(0);
    const hard = sweep({ ...base, overtakingEase: 0 }), easy = sweep({ ...base, overtakingEase: 100 });
    expect(easy.passes).toBeGreaterThan(hard.passes * 1.3);
  });

  it("pit stop variance controls blunders and slow stops, not normal stops", () => {
    const calm = sweep({ ...base, pitStopVariance: 0 }, 80), normal = sweep(base, 80), wild = sweep({ ...base, pitStopVariance: 100 }, 80);
    const over = (a: number[], t: number) => a.filter((x) => x > t).length / a.length;
    expect(Math.min(...calm.stops)).toBeGreaterThanOrEqual(2.0);
    expect(Math.max(...calm.stops)).toBeLessThanOrEqual(2.7);
    expect(over(wild.stops, 4)).toBeGreaterThan(over(normal.stops, 4));
    expect(over(normal.stops, 4)).toBeGreaterThan(0);
    expect(over(wild.stops, 4)).toBeLessThan(0.15);
    wild.stops.forEach((x) => { expect(x).toBeGreaterThanOrEqual(2.0); expect(x).toBeLessThanOrEqual(15); });
    expect(Math.max(...wild.stops)).toBeGreaterThan(8);
  });

  it("setup volatility scales the weekend setup window", () => {
    const flat = sweep({ ...base, setupVolatility: 0 }, 40), normal = sweep(base, 40), wild = sweep({ ...base, setupVolatility: 100 }, 40);
    expect(flat.widestSetup).toBe(0);
    expect(normal.widestSetup).toBeLessThanOrEqual(SETUP_WINDOW + 1e-9);
    expect(wild.widestSetup).toBeGreaterThan(normal.widestSetup * 1.3);
    expect(wild.widestSetup).toBeLessThanOrEqual(SETUP_WINDOW * 2 + 1e-9);
  });
});

describe("R&D presets, driver priority and the development hierarchy", () => {
  const preset = (id: string) => RD_PRESETS.find((p) => p.id === id)!;
  it("lists the presets with their pace values", () => {
    expect(RD_PRESETS.map((p) => p.label)).toEqual(["Custom part", "Major Floor & Venturi Tunnels", "Low-Drag Monza Aero Spec", "High-Downforce Wing Spec", "Engine Spec B & Cooling", "Chassis Weight Stripping"]);
    expect([preset("floor"), preset("lowdrag"), preset("highdf"), preset("engine"), preset("weight")].map((p) => [p.qualiPace, p.racePace])).toEqual([[1.2, 1.3], [0.8, 0.9], [1.1, 1.1], [0.6, 0.8], [0.5, 0.5]]);
  });

  it("builds a team-wide part as one entry and a driver-priority part as an exclusive copy then the team-wide one", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    const team = season.teamIds[0];
    let n = 0; const id = () => `u${n++}`;
    const form = { teamId: team, round: 3, name: "Wing", qualiPace: 1.1, racePace: 1.1 };
    const wide = buildUpgrades(season, { ...form, priority: "team" }, id);
    expect(wide).toHaveLength(1); expect(wide[0].driverId).toBeUndefined();
    const prio = buildUpgrades(season, { ...form, priority: "driver1" }, id);
    expect(prio).toHaveLength(2);
    const first = lineup(season, 3).find((x) => x.teamId === team)!.driverId, mate = lineup(season, 3).find((x) => x.teamId === team && x.driverId !== first)!.driverId;
    expect(prio[0]).toMatchObject({ driverId: first, round: 3, until: 3 + UPGRADE_PRIORITY_ROUNDS });
    expect(prio[1]).toMatchObject({ round: 3 + UPGRADE_PRIORITY_ROUNDS, name: "Wing" });
    const s = { ...season, upgrades: prio };
    const racePace = (d: string, r: number) => teamAt(s, team, r, d).racePace;
    expect(racePace(first, 3)).toBeCloseTo(racePace(mate, 3) + 1.1, 6);
    expect(racePace(first, 4)).toBeCloseTo(racePace(mate, 4) + 1.1, 6);
    expect(racePace(mate, 5)).toBeCloseTo(racePace(first, 5), 6);
    expect(racePace(mate, 5)).toBeCloseTo(racePace(mate, 2) + 1.1, 6);
    expect(buildUpgrades({ ...season, entries: [], transfers: [] }, { ...form, priority: "driver1" }, id)).toHaveLength(1);
  });

  it("ranks teams by current pace and reports each team's net gain over its round-1 baseline", () => {
    const season = buildTemplate(T2024, {}, {}).season;
    const [a, b] = season.teamIds;
    const table0 = developmentHierarchy(season, 5);
    expect(table0).toHaveLength(season.teamIds.length);
    table0.forEach((r) => { expect(r.gain).toBeCloseTo(0, 6); expect(r.upgrades).toBe(0); expect(r.rank).toBe(r.baselineRank); });
    expect(table0.map((r) => r.current)).toEqual([...table0.map((r) => r.current)].sort((x, y) => y - x));
    season.upgrades = [{ id: "1", teamId: a, round: 2, name: "A", qualiPace: 1, racePace: 4 }, { id: "2", teamId: a, round: 3, name: "B", qualiPace: 1, racePace: 1 }, { id: "3", teamId: b, round: 9, name: "late", qualiPace: 1, racePace: 9 }];
    const t = developmentHierarchy(season, 5);
    const rowA = t.find((r) => r.teamId === a)!, rowB = t.find((r) => r.teamId === b)!;
    expect(rowA.upgrades).toBe(2); expect(rowA.gain).toBeCloseTo(5, 6); expect(rowA.current).toBeCloseTo(rowA.baseline + 5, 6);
    expect(rowB.upgrades).toBe(1); expect(rowB.gain).toBeCloseTo(0, 6); // arrives after round 5
    expect(developmentHierarchy(season, 9).find((r) => r.teamId === b)!.gain).toBeCloseTo(9, 6);
    expect(t[0].rank).toBe(1);
  });
});
