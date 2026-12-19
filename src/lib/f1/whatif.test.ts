import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { computeSeason } from "./compute";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "./sim";
import {
  addEdit, applyScenario, baseOf, championsBySystem, clearRestores, dnfCause, dnfKey, dnfLedger, dnfRows, fixDriverLuck, luckTable, newScenario, reclassify,
  restoreTarget, setRestorePlace, setRestored, titleOf, titleRace, toggleCause,
} from "./whatif";
import type { Result, Season } from "./types";

function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
afterEach(() => vi.restoreAllMocks());

// Stand-in drivers a…g are mapped to real entrants so the season actually scores them.
const IDS = buildTemplate(T2024, {}, {}).season.entries.map((e) => e.driverId);
const ID: Record<string, string> = Object.fromEntries("abcdefg".split("").map((l, i) => [l, IDS[i]]));
const LETTER: Record<string, string> = Object.fromEntries(Object.entries(ID).map(([l, id]) => [id, l]));
const letter = (id: string) => LETTER[id] ?? id;

const res = (l: string, status: Result["status"], extra: Partial<Result> = {}): Result => ({ driverId: ID[l] ?? l, grid: 1, laps: 50, time: status === "FIN" ? "+1s" : "Engine", status, fastestLap: false, pointsOverride: null, lapsLed: 0, ...extra });

/** One race, ten-point scale 10-8-6-5-4-3-2-1: easy to check by hand. */
function tiny(rows: Result[]): Season {
  const season = buildTemplate(T2024, {}, {}).season;
  season.races = season.races.slice(0, 1);
  season.races[0].results = rows; season.races[0].sprintResults = []; season.races[0].status = "completed";
  season.points = { ...season.points, race: [10, 8, 6, 5, 4, 3, 2, 1], sprint: [], fastestLap: 0, pole: 0, flTopN: 10, bestResults: 99 };
  season.scenarios = [];
  return season;
}
const pts = (s: Season) => Object.fromEntries(computeSeason(s).driverStandings.map((d) => [letter(d.id), d.points]));
const order = (s: Season) => s.races[0].results.map((r) => `${letter(r.driverId)}${r.status === "FIN" ? "" : "*"}`);

describe("cause of a retirement", () => {
  it("groups reasons the simulator and typical hand-typed results use", () => {
    expect(["Engine", "Gearbox", "Hydraulics", "Power unit", "Brakes", "Suspension", "Puncture", "Overheating", "Water leak"].map((r) => dnfCause({ reason: r, time: r }))).toEqual(Array(9).fill("mechanical"));
    expect(["Crash", "Spin", "Went off track", "Driver error"].map((r) => dnfCause({ reason: r, time: r }))).toEqual(Array(4).fill("driver"));
    expect(["Collision", "Contact with rival", "Clash at turn 1"].map((r) => dnfCause({ reason: r, time: r }))).toEqual(Array(3).fill("collision"));
    expect(dnfCause({ reason: undefined, time: "DNF" })).toBe("unknown");
    expect(dnfCause({ reason: undefined, time: "Collision" })).toBe("collision");
  });
});

describe("restoring a DNF into the classification", () => {
  const base = () => tiny([res("a", "FIN"), res("b", "FIN"), res("c", "FIN"), res("d", "FIN"), res("e", "DNF", { runPos: 2, dnfLap: 30, reason: "Engine", grid: 2 }), res("f", "DNF", { runPos: 4, reason: "Crash", time: "Crash", grid: 6 })]);
  const row = (s: Season, l: string) => dnfRows(s).find((r) => letter(r.driverId) === l)!;

  it("lists retirements with the place they were running, and flags guesses", () => {
    const s = base();
    expect(dnfRows(s).map((r) => [letter(r.driverId), r.runPos, r.posSource, r.cause, r.lap])).toEqual([["e", 2, "known", "mechanical", 30], ["f", 4, "known", "driver", null]]);
    const s2 = base(); s2.races[0].results.forEach((r) => { delete r.runPos; });
    const e = dnfRows(s2).find((r) => letter(r.driverId) === "e")!;
    expect(e.posSource).toBe("estimated");
    expect(e.runPos).toBeGreaterThanOrEqual(1); expect(e.runPos).toBeLessThanOrEqual(5);
  });

  it("puts the driver back where he was running, pushes everyone behind down, and re-scores the whole field", () => {
    const s = base();
    expect(pts(s)).toMatchObject({ a: 10, b: 8, c: 6, d: 5, e: 0 });
    const sc = newScenario(1); setRestored(sc, row(s, "e"), true);
    const alt = applyScenario(s, sc);
    expect(order(alt)).toEqual(["a", "e", "b", "c", "d", "f*"]);
    expect(pts(alt)).toMatchObject({ a: 10, e: 8, b: 6, c: 5, d: 4 });
    expect(pts(s)).toMatchObject({ e: 0 }); // the real season is untouched
    expect(s.races[0].results.find((r) => r.driverId === ID.e)!.status).toBe("DNF");
  });

  it("restores several DNFs in one race to their own places", () => {
    const s = base();
    const sc = newScenario(1); toggleCause(sc, "mechanical"); toggleCause(sc, "driver");
    expect(order(applyScenario(s, sc))).toEqual(["a", "e", "b", "f", "c", "d"]);
    expect(pts(applyScenario(s, sc))).toMatchObject({ a: 10, e: 8, b: 6, f: 5, c: 4, d: 3 });
  });

  it("restores a driver at a chosen place, clamping to the end of the field", () => {
    const s = base();
    const sc = newScenario(1); setRestorePlace(sc, row(s, "e"), 1);
    expect(order(applyScenario(s, sc)).slice(0, 2)).toEqual(["e", "a"]);
    setRestorePlace(sc, row(s, "e"), 99);
    expect(order(applyScenario(s, sc))).toEqual(["a", "b", "c", "d", "e", "f*"]);
  });

  it("restores by cause, lets individual DNFs opt out, and honours the legacy perfect-reliability switch", () => {
    const s = base();
    const sc = newScenario(1); toggleCause(sc, "mechanical");
    expect(restoreTarget(sc, row(s, "e"))).toBe(0); expect(restoreTarget(sc, row(s, "f"))).toBeNull();
    setRestored(sc, row(s, "e"), false);
    expect(restoreTarget(sc, row(s, "e"))).toBeNull();
    expect(order(applyScenario(s, sc))).toEqual(order(s));
    setRestored(sc, row(s, "e"), true);
    expect(restoreTarget(sc, row(s, "e"))).toBe(0);
    const legacy = newScenario(2, { noDnf: true });
    expect(order(applyScenario(s, legacy))).toEqual(["a", "e", "b", "f", "c", "d"]);
    clearRestores(sc);
    expect(order(applyScenario(s, sc))).toEqual(order(s));
  });

  it("leaves excluded drivers and races out", () => {
    const s = base();
    const sc = newScenario(1, { noDnf: true, excludedDrivers: [ID.a] });
    expect(order(applyScenario(s, sc))).toEqual(["e", "b", "f", "c", "d"]);
    expect(computeSeason(applyScenario(s, newScenario(2, { excludedRaces: [s.races[0].id] }))).driverStandings.every((d) => d.points === 0)).toBe(true);
  });

  it("applies hand-made edits: finish in a place, or retire; edits beat DNF restores", () => {
    const s = base();
    const sc = newScenario(1);
    addEdit(sc, { raceId: s.races[0].id, driverId: ID.d, kind: "finish", position: 1 });
    expect(order(applyScenario(s, sc))).toEqual(["d", "a", "b", "c", "e*", "f*"]);
    addEdit(sc, { raceId: s.races[0].id, driverId: ID.a, kind: "retire" });
    expect(order(applyScenario(s, sc))).toEqual(["d", "b", "c", "a*", "e*", "f*"]);
    expect(pts(applyScenario(s, sc))).toMatchObject({ d: 10, b: 8, c: 6, a: 0 });
    addEdit(sc, { raceId: s.races[0].id, driverId: ID.e, kind: "finish", position: 3 });
    toggleCause(sc, "mechanical");
    expect(applyScenario(s, sc).races[0].results.findIndex((r) => r.driverId === ID.e)).toBe(2);
    addEdit(sc, { raceId: s.races[0].id, driverId: ID.e, kind: "retire" });
    expect(sc.edits!.filter((e) => e.driverId === ID.e)).toHaveLength(1); // one edit per driver per race
    expect(reclassify([res("a", "FIN")], [{ driverId: "ghost", pos: 1 }])).toHaveLength(1);
  });

  it("measures the swing of each retirement: own points regained, rivals' loss and the effect on the title", () => {
    const s = tiny([res("a", "FIN"), res("b", "FIN"), res("c", "FIN"), res("d", "DNF", { runPos: 1, grid: 1 })]);
    const sc = newScenario(1);
    const [l] = dnfLedger(s, sc);
    expect(l.ownGain).toBe(10);
    expect(l.othersLoss).toBe(2 + 2 + 1 + 0 - 0); // a 10→8, b 8→6, c 6→5
    expect(l.title).toEqual({ champion: ID.d, margin: 2 });
    expect(l.flipsTitle).toBe(true);
    const s2 = tiny([res("a", "FIN"), res("b", "FIN"), res("c", "FIN"), res("d", "DNF", { runPos: 3, grid: 1 })]);
    expect(dnfLedger(s2, sc)[0].flipsTitle).toBe(false);
    expect(dnfLedger(s2, sc)[0].ownGain).toBe(6);
  });

  it("tallies luck: points a driver lost to his own DNFs, points he inherited, and his points in a perfect season", () => {
    const s = tiny([res("a", "FIN"), res("b", "FIN"), res("c", "DNF", { runPos: 1, grid: 1 }), res("d", "FIN")]);
    const l = Object.fromEntries(luckTable(s, newScenario(1)).map((r) => [letter(r.driverId), r]));
    expect(l.c).toMatchObject({ dnfs: 1, actual: 0, lost: 10, inherited: 0, net: -10, perfect: 10 });
    expect(l.a).toMatchObject({ dnfs: 0, actual: 10, lost: 0, inherited: 2, net: 2, perfect: 8 });
    expect(l.b).toMatchObject({ inherited: 2, perfect: 6 });
    expect(l.c.byCause.mechanical).toBe(1);
  });

  it("reports the champion under every points system", () => {
    const s = tiny([res("a", "FIN"), res("b", "FIN")]);
    const rows = championsBySystem(s, newScenario(1));
    expect(rows[0]).toMatchObject({ name: "Season's own", champion: ID.a, margin: 2 });
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.every((r) => r.champion === ID.a)).toBe(true);
    expect(titleOf([])).toEqual({ champion: null, margin: 0 });
  });
});

describe("on a simulated season", () => {
  function season(races = 14, seed = 77) {
    const s = buildTemplate(T2024, {}, {}).season;
    s.races = s.races.slice(0, races);
    vi.spyOn(Math, "random").mockImplementation(seeded(seed));
    s.races.forEach((r) => simulateWeekend(s, r, defaultConditions(r), DEFAULT_SETTINGS));
    vi.restoreAllMocks();
    return s;
  }

  it("records the lap and running position of every retirement, matching the race replay", () => {
    const s = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(5));
    let seen = 0;
    for (const race of s.races.slice(0, 10)) {
      const out = simulateWeekend(s, race, defaultConditions(race), DEFAULT_SETTINGS)!.r!;
      out.results.filter((r) => r.status === "DNF").forEach((r) => {
        seen++;
        expect(r.dnfLap).toBeGreaterThanOrEqual(1);
        const frame = out.replay.frames[r.dnfLap! - 1].cars.filter((c) => !c.out);
        expect(frame[r.runPos! - 1].id).toBe(r.driverId);
      });
    }
    expect(seen).toBeGreaterThan(8);
  });

  it("makes restoring every DNF worth real points and never lowers the driver who retires", () => {
    const s = season();
    const rows = dnfRows(s);
    expect(rows.length).toBeGreaterThan(8);
    expect(rows.every((r) => r.posSource === "known" && r.runPos >= 1)).toBe(true);
    const led = dnfLedger(s, newScenario(1));
    led.forEach((r) => { expect(r.ownGain).toBeGreaterThanOrEqual(0); expect(r.othersLoss).toBeGreaterThanOrEqual(0); });
    expect(led.some((r) => r.ownGain > 0)).toBe(true);
    // A restored car at P1 is worth the winner's points, give or take bonuses.
    const winnerPts = s.points.race[0];
    led.filter((r) => r.runPos === 1 && r.session === "race").forEach((r) => expect(r.ownGain).toBeGreaterThanOrEqual(winnerPts));
  });

  it("luck: restoring only his own DNFs never costs a driver points, and the league of luck adds up", () => {
    const s = season();
    const luck = luckTable(s, newScenario(1));
    luck.forEach((l) => { expect(l.lost).toBeGreaterThanOrEqual(0); expect(l.inherited).toBeGreaterThanOrEqual(-1e-9); expect(l.net).toBeCloseTo(l.inherited - l.lost, 9); });
    expect(luck.reduce((n, l) => n + l.dnfs, 0)).toBe(dnfRows(s).length);
    const unlucky = luck.filter((l) => l.dnfs > 0).sort((a, b) => a.net - b.net)[0];
    expect(unlucky.net).toBeLessThan(0);
    const sc = newScenario(1); fixDriverLuck(sc, dnfRows(s), unlucky.driverId);
    const pts0 = Object.fromEntries(computeSeason(applyScenario(s, baseOf(sc))).driverStandings.map((d) => [d.id, d.points]));
    const pts1 = Object.fromEntries(computeSeason(applyScenario(s, sc)).driverStandings.map((d) => [d.id, d.points]));
    expect(pts1[unlucky.driverId] - pts0[unlucky.driverId]).toBe(unlucky.lost);
  });

  it("is quick enough to run live for a whole season", () => {
    const s = season(24, 9);
    const t0 = performance.now();
    dnfLedger(s, newScenario(1)); luckTable(s, newScenario(1)); championsBySystem(s, newScenario(1));
    expect(performance.now() - t0).toBeLessThan(6000);
  });

  it("keeps old saved scenarios working", () => {
    const s = season(8);
    const legacy = { id: "x", name: "old", preset: "", excludedRaces: [], excludedDrivers: [], noDnf: true, noFastestLap: false };
    const alt = applyScenario(s, legacy);
    expect(alt.races.every((r) => r.results.every((x) => x.status === "FIN"))).toBe(true);
    expect(dnfKey("r", "race", "d")).toBe("r:race:d");
  });
});

describe("the title race round by round", () => {
  /** Three rounds, hand-checked: real A 26 / C 24 / B 16; with B's round-2 retirement at P1 restored, B 26 / A 24 / C 22. */
  function three(): Season {
    const season = buildTemplate(T2024, {}, {}).season;
    season.races = season.races.slice(0, 3);
    const rounds = [
      [res("a", "FIN"), res("c", "FIN"), res("b", "FIN")],
      [res("a", "FIN"), res("c", "FIN"), res("d", "FIN"), res("b", "DNF", { runPos: 1, reason: "Engine", time: "Engine" })],
      [res("b", "FIN"), res("c", "FIN"), res("a", "FIN"), res("d", "FIN")],
    ];
    season.races.forEach((r, i) => { r.results = rounds[i]; r.sprintResults = []; r.status = "completed"; });
    season.points = { ...season.points, race: [10, 8, 6, 5, 4, 3, 2, 1], sprint: [], fastestLap: 0, pole: 0, flTopN: 10, bestResults: 99 };
    return season;
  }
  const restoreB = (s: Season) => { const sc = newScenario(1); setRestored(sc, dnfRows(s).find((r) => r.driverId === ID.b)!, true); return sc; };

  it("tracks cumulative points for the real season and the scenario, and finds the round the title changes hands", () => {
    const s = three();
    const t = titleRace(s, restoreB(s));
    expect(t.rounds.map((r) => r.round)).toEqual([1, 2, 3]);
    expect(t.real[ID.a]).toEqual([10, 20, 26]); expect(t.alt[ID.a]).toEqual([10, 18, 24]);
    expect(t.real[ID.b]).toEqual([6, 6, 16]); expect(t.alt[ID.b]).toEqual([6, 16, 26]);
    expect(t.realLeader).toEqual([ID.a, ID.a, ID.a]);
    expect(t.altLeader).toEqual([ID.a, ID.a, ID.b]);
    expect(t.divergent).toEqual([3]);
    expect(t.leadChanges).toEqual([3]);
    expect(t.contenders).toEqual(expect.arrayContaining([ID.a, ID.b, ID.c]));
  });

  it("is identical to the real season when the scenario changes nothing, and ends on the scenario's final standings", () => {
    const s = three();
    const none = titleRace(s, newScenario(1));
    expect(none.alt).toEqual(none.real); expect(none.divergent).toEqual([]); expect(none.leadChanges).toEqual([]);
    const sc = restoreB(s), t = titleRace(s, sc);
    const final = Object.fromEntries(computeSeason(applyScenario(s, sc)).driverStandings.map((d) => [d.id, d.points]));
    t.contenders.forEach((id) => { expect(t.alt[id][2]).toBe(final[id]); expect(t.real[id][2]).toBe(computeSeason(s).drivers[id].points); });
  });

  it("follows the scenario's other rules: an excluded race scores nothing, a different points system re-scores every round", () => {
    const s = three();
    const noRace3 = titleRace(s, newScenario(1, { excludedRaces: [s.races[2].id] }));
    expect(noRace3.alt[ID.a]).toEqual([10, 20, 20]); expect(noRace3.real[ID.a]).toEqual([10, 20, 26]);
    const modern = titleRace(s, newScenario(2, { preset: "Modern F1" }));
    expect(modern.alt[ID.a][0]).toBe(25); expect(modern.real[ID.a][0]).toBe(10);
  });

  it("does not need the real season to be finished: only completed races are plotted", () => {
    const s = three(); s.races[2].results = []; s.races[2].status = "scheduled";
    expect(titleRace(s, newScenario(1)).rounds).toHaveLength(2);
    s.races.forEach((r) => { r.results = []; r.status = "scheduled"; });
    expect(titleRace(s, newScenario(1)).rounds).toEqual([]);
  });
});
