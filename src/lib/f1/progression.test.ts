import { afterEach, describe, expect, it, vi } from "vitest";
import { libraryItems } from "./library";
import { T2016, T2017 } from "./library/data-2010s";
import { careerSeasonCopy, startCareer } from "./driverMode";
import { driverCareerDetails } from "./career";
import { lineup, teamOf } from "./compute";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "./sim";
import { advanceSeason, estimateAge, nextYearSunday, overall, rotateCalendar } from "./progression";
import type { Driver, Season, Team } from "./types";

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed + 0.5) / 4294967296;
  };
}
afterEach(() => vi.restoreAllMocks());

function build(year: number) {
  const b = libraryItems().find((i) => i.year === year && !i.series)!.build({}, {});
  return { season: b.season, drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])) as Record<string, Driver>, teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) as Record<string, Team> };
}
function simulateAll(s: Season, seed = 5) {
  vi.spyOn(Math, "random").mockImplementation(seeded(seed));
  s.races.forEach((r) => simulateWeekend(s, r, defaultConditions(r), DEFAULT_SETTINGS));
  vi.restoreAllMocks();
}

describe("historical year transitions", () => {
  const setup = () => {
    const { season, drivers, teams } = build(2015);
    const s = careerSeasonCopy(season, "Career");
    startCareer(s, "lewis-hamilton", "mercedes", 5);
    s.ratings!.drivers["lewis-hamilton"].qualiPace = 99;
    simulateAll(s);
    return { s, drivers, teams };
  };

  it("pulls the authentic next year's calendar and real grid", () => {
    const { s, drivers, teams } = setup();
    const out = advanceSeason({ season: s, teamId: "mercedes", drivers, teams, allSeasons: [s] });
    expect(out.mode).toBe("historical");
    expect(out.season.year).toBe(2016);
    expect(out.season.races.map((r) => r.name)).toEqual(T2016.races.map((r) => r[0]));
    expect(out.season.races.every((r) => r.results.length === 0 && r.quali.length === 0)).toBe(true);
    expect(teamOf(out.season, "max-verstappen", 1)).toBe("tororosso");
    expect(teamOf(out.season, "max-verstappen", 5)).toBe("redbull");
    expect(out.season.offseason?.mode).toBe("historical");
  });

  it("keeps the player in their signed seat with their trained ratings and career state", () => {
    const { s, drivers, teams } = setup();
    const out = advanceSeason({ season: s, teamId: "mercedes", drivers, teams, allSeasons: [s] });
    expect(teamOf(out.season, "lewis-hamilton", 1)).toBe("mercedes");
    expect(lineup(out.season, 1).filter((x) => x.teamId === "mercedes")).toHaveLength(2);
    expect(out.season.ratings!.drivers["lewis-hamilton"].qualiPace).toBe(99);
    expect(out.season.driverMode?.seasonNumber).toBe(2);
    expect(out.season.driverMode?.reputation).toBe(s.driverMode!.reputation);
    const career = driverCareerDetails([s, out.season], "lewis-hamilton");
    expect(career.timeline).toHaveLength(2);
    expect(career.timeline.map((t) => t.year)).toEqual([2015, 2016]);
  });

  it("gives the player a comparable seat when their team has left the grid", () => {
    const { s, drivers, teams } = setup();
    const gone = s.teamIds.find((id) => !T2016.teams.some((t) => t[0] === id));
    // 2015 → 2016: Lotus becomes Renault, Marussia stays; fall back to the closest equivalent if some team vanished.
    const missing = s.teamIds.filter((id) => !T2016.teams.some((t) => t[0] === id));
    expect(missing.length === 0 || !!gone).toBe(true);
    if (!missing.length) return;
    const lost = missing[0];
    const s2 = careerSeasonCopy(s, "Lost seat");
    startCareer(s2, "lewis-hamilton", lost, 3);
    const out = advanceSeason({ season: s2, teamId: lost, drivers, teams, allSeasons: [s2] });
    const seat = teamOf(out.season, "lewis-hamilton", 1)!;
    expect(T2016.teams.some((t) => t[0] === seat)).toBe(true);
    expect(out.report.some((l) => l.includes("not on the 2016 grid"))).toBe(true);
  });

  it("never mutates the source season", () => {
    const { s, drivers, teams } = setup();
    const before = JSON.stringify(s);
    advanceSeason({ season: s, teamId: "mercedes", drivers, teams, allSeasons: [s] });
    expect(JSON.stringify(s)).toBe(before);
  });

  it("does not turn non-F1 series into Formula 1", () => {
    const fe = libraryItems().find((i) => i.series && /formula e/i.test(i.series));
    if (!fe) return;
    const b = fe.build({}, {});
    const out = advanceSeason({ season: b.season, drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])), rng: seeded(3) });
    expect(out.mode).toBe("market");
  });

  it("works without a driver career (plain season advance)", () => {
    const { season, drivers, teams } = build(2015);
    const out = advanceSeason({ season, drivers, teams, allSeasons: [season] });
    expect(out.season.year).toBe(2016);
    expect(out.season.driverMode).toBeUndefined();
  });
});

describe("AI silly season", () => {
  const source = () => {
    const { season, drivers, teams } = build(2026);
    const s = careerSeasonCopy(season, "Career");
    startCareer(s, "max-verstappen", "redbull", 6);
    simulateAll(s);
    return { s, drivers, teams };
  };

  it("keeps a valid, full grid for any seed and keeps the player in the chosen seat", () => {
    const { s, drivers, teams } = source();
    const before = JSON.stringify(s);
    for (let seed = 1; seed <= 40; seed++) {
      const out = advanceSeason({ season: s, teamId: seed % 2 ? "redbull" : "ferrari", drivers, teams, allSeasons: [s], rng: seeded(seed * 101) });
      expect(out.mode).toBe("market");
      const n = out.season;
      expect(n.year).toBe(2027);
      const known = new Set([...Object.keys(drivers), ...out.newDrivers.map((d) => d.id)]);
      const field = lineup(n, 1);
      expect(new Set(field.map((f) => f.driverId)).size).toBe(field.length);
      field.forEach((f) => expect(known.has(f.driverId)).toBe(true));
      const perTeam = new Map<string, number>();
      field.forEach((f) => perTeam.set(f.teamId, (perTeam.get(f.teamId) ?? 0) + 1));
      expect([...perTeam.values()].every((c) => c === 2)).toBe(true);
      expect(perTeam.size).toBe(11);
      expect(teamOf(n, "max-verstappen", 1)).toBe(seed % 2 ? "redbull" : "ferrari");
      expect(n.driverMode?.seasonNumber).toBe(2);
      out.newDrivers.forEach((d) => { expect(n.ratings!.drivers[d.id]).toBeDefined(); expect(d.dob).toMatch(/^\d{4}-/); });
      expect(n.races.every((r) => r.results.length === 0 && r.status === "scheduled")).toBe(true);
    }
    expect(JSON.stringify(s)).toBe(before);
  });

  it("retires veterans, sacks underperformers, promotes top performers and graduates rookies", () => {
    const { s, drivers, teams } = source();
    const lines: string[] = [];
    for (let seed = 1; seed <= 60; seed++) lines.push(...advanceSeason({ season: s, teamId: "redbull", drivers, teams, allSeasons: [s], rng: seeded(seed * 977) }).report);
    const has = (re: RegExp) => lines.filter((l) => re.test(l)).length;
    expect(has(/retires from Formula 1/)).toBeGreaterThan(0);
    expect(has(/drop /)).toBeGreaterThan(0);
    expect(has(/is promoted from/)).toBeGreaterThan(0);
    expect(has(/graduates to/)).toBeGreaterThan(0);
    expect(has(/F2 champion|F2 runner-up|F2 graduate|F3 graduate/)).toBeGreaterThan(0);
  });

  it("never retires the player and is reproducible for a given seed", () => {
    const { s, drivers, teams } = source();
    const a = advanceSeason({ season: s, teamId: "redbull", drivers, teams, allSeasons: [s], rng: seeded(11) });
    const b = advanceSeason({ season: s, teamId: "redbull", drivers, teams, allSeasons: [s], rng: seeded(11) });
    expect(a.report).toEqual(b.report);
    expect(a.season.entries).toEqual(b.season.entries);
    expect(a.season.races.map((r) => r.name)).toEqual(b.season.races.map((r) => r.name));
    for (let seed = 1; seed <= 30; seed++) expect(advanceSeason({ season: s, teamId: "redbull", drivers, teams, rng: seeded(seed) }).report.some((l) => l.includes("Max Verstappen") && /retires/.test(l))).toBe(false);
  });

  it("develops young drivers upward and veterans downward", () => {
    const { s, drivers, teams } = source();
    let rookieGain = 0, rookies = 0, vetDrop = 0, vets = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const out = advanceSeason({ season: s, teamId: "redbull", drivers, teams, allSeasons: [s], rng: seeded(seed * 31) });
      out.newDrivers.forEach((d) => { rookies++; rookieGain += overall(out.season.ratings!.drivers[d.id]); });
      ["fernando-alonso", "lewis-hamilton"].forEach((id) => {
        const r = out.season.ratings!.drivers[id];
        if (r && lineup(out.season, 1).some((x) => x.driverId === id)) { vets++; vetDrop += overall(s.ratings!.drivers[id]) - overall(r); }
      });
    }
    expect(rookies).toBeGreaterThan(0);
    expect(rookieGain / rookies).toBeGreaterThan(65);
    if (vets) expect(vetDrop / vets).toBeGreaterThan(0);
  });

  it("estimates ages from the real debut year and from the date of birth when known", () => {
    const { drivers } = source();
    expect(estimateAge(drivers["fernando-alonso"], "fernando-alonso", 2027, new Map())).toBeGreaterThanOrEqual(44);
    expect(estimateAge({ ...drivers["fernando-alonso"], dob: "1981-07-29" }, "fernando-alonso", 2027, new Map())).toBe(46);
    expect(estimateAge({ id: "x", name: "Nobody Atall", code: "NOB", nationality: "GB", number: 9, dob: "2006-01-01", bio: "" }, "x", 2027, new Map())).toBe(21);
  });
});

describe("calendar rotation", () => {
  const races = () => build(2026).season.races;
  it("keeps the opener and finale, shifts the middle and never rests heritage venues", () => {
    const src = races().filter((r) => r.status !== "cancelled");
    let changed = 0, added = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { races: out, notes } = rotateCalendar(races(), seeded(seed * 53));
      expect(out[0].name).toBe(src[0].name);
      expect(out[out.length - 1].name).toBe(src[src.length - 1].name);
      expect(out).toHaveLength(src.length);
      expect(out.some((r) => /monaco/i.test(r.circuit))).toBe(true);
      expect(out.some((r) => /monza/i.test(r.circuit))).toBe(true);
      expect(out.filter((r) => r.sprint).length).toBe(src.filter((r) => r.sprint).length);
      expect(new Set(out.map((r) => r.circuit)).size).toBe(out.length);
      out.forEach((r) => { expect(new Date(r.date).getUTCDay()).toBe(0); expect(r.date.startsWith("2027")).toBe(true); });
      changed += Number(out.some((r, i) => r.name !== src[i].name));
      added += Number(notes.some((n) => /joins the calendar/.test(n)));
    }
    expect(changed).toBeGreaterThan(50);
    expect(added).toBeGreaterThan(10);
  });
  it("moves a date to the nearest Sunday of the following year", () => {
    ["2026-03-08", "2026-07-26", "2025-12-14", "2024-02-29"].forEach((d) => expect(new Date(nextYearSunday(d)).getUTCDay()).toBe(0));
    expect(nextYearSunday("")).toBe("");
    expect(T2017.races.length).toBeGreaterThan(0);
  });
});
