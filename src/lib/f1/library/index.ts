import type { Driver, Season, Team } from "../types";
import { POINTS_PRESETS } from "../points";
import { uid } from "../format";
import { defaultDriver, teamPreset } from "../sim";
import { build2006, SEED_DRIVERS, SEED_TEAMS } from "../seed";
import type { SeasonTemplate, TplDriver } from "./types";
import { T2024, T2025, T2026 } from "./data-modern";
import { T2004, T2007 } from "./data-2000s";
import * as N from "./data-1990s-b";
import * as A from "./data-1990s-a";
import * as M from "./data-2010s";
import { FE2017, MGP2006 } from "./data-other";

/** Add a season by appending its definition here — the browser and builder pick it up automatically. */
export const LIBRARY: SeasonTemplate[] = [T2026, T2025, T2024, M.T2023, M.T2022, M.T2021, M.T2020, M.T2019, M.T2018, M.T2017, M.T2016, M.T2015, M.T2014, M.T2013, M.T2012, M.T2011, M.T2010, T2007, T2004, N.T2003, N.T2002, N.T2001, N.T2000, N.T1999, N.T1998, N.T1997, A.T1996, A.T1995, A.T1994, A.T1993, A.T1992, A.T1991, A.T1990, MGP2006, FE2017];

export const DECADES = ["1950", "1960", "1970", "1980", "1990", "2000", "2010", "2020"];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const slug = (s: string) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface Built { season: Season; drivers: Driver[]; teams: Team[] }

export function buildTemplate(t: SeasonTemplate, existingDrivers: Record<string, Driver>, existingTeams: Record<string, Team>): Built {
  const byName = new Map(Object.values(existingDrivers).map((d) => [norm(d.name), d]));
  const outDrivers: Driver[] = [];
  const idFor: Record<string, string> = {};
  const ratings: NonNullable<Season["ratings"]> = { teams: {}, drivers: {}, form: {} };
  const addDriver = ([name, nat, num, rating]: TplDriver) => {
    const ex = byName.get(norm(name));
    const id = ex?.id ?? slug(name);
    idFor[name] = id;
    if (!ex && !outDrivers.some((d) => d.id === id)) {
      const last = name.split(" ").pop() ?? name;
      outDrivers.push({ id, name, code: norm(last).slice(0, 3).toUpperCase(), nationality: nat, number: num, dob: "", bio: "" });
    }
    const b = rating ?? 80;
    ratings.drivers[id] = { ...defaultDriver(b), qualiPace: b, racePace: b, experience: Math.min(99, b - 4), mistakeRate: Math.max(5, 100 - b) };
    return { id, num };
  };
  const outTeams: Team[] = [];
  const entries: Season["entries"] = [];
  t.teams.forEach(([id, name, constructor, nat, engine, principal, color, tier, drs]) => {
    if (!existingTeams[id]) outTeams.push({ id, name, constructor, nationality: nat, engine, principal, color });
    ratings.teams[id] = teamPreset(tier);
    drs.forEach((d) => { const r = addDriver(d); entries.push({ driverId: r.id, teamId: id, number: r.num }); });
  });
  (t.extraDrivers ?? []).forEach((d) => { const r = addDriver(d); entries.push({ driverId: r.id, teamId: null, number: r.num }); });
  const teamAtRound = (driverId: string) => entries.find((e) => e.driverId === driverId)?.teamId ?? null;
  const transfers: Season["transfers"] = [];
  [...(t.transfers ?? [])].sort((a, b) => a[2] - b[2]).forEach(([name, to, round]) => {
    const driverId = idFor[name];
    if (!driverId) return;
    const prev = [...transfers].reverse().find((x) => x.driverId === driverId);
    transfers.push({ id: uid(), driverId, fromTeamId: prev ? prev.toTeamId : teamAtRound(driverId), toTeamId: to, effectiveRound: round, fee: "", note: "Historical change" });
  });
  const season: Season = {
    id: uid(), year: t.year, name: t.name, teamIds: t.teams.map((x) => x[0]), entries, transfers,
    races: t.races.map(([name, circuit, country, date, sprint, cancelled]) => ({
      id: uid(), name, circuit, country, date, sprint: !!sprint, status: cancelled ? "cancelled" : "scheduled", results: [], sprintResults: [], quali: [], notes: cancelled ? "Cancelled" : "",
    })),
    points: { ...structuredClone(POINTS_PRESETS[t.points] ?? POINTS_PRESETS["Modern F1"]), ...(t.year === 1990 ? { bestResults: 11 } : {}) },
    notes: `Official ${t.year} grid and calendar. Qualifying: ${t.qualiFormat}. Race: ${t.raceFormat}.`,
    createdAt: Date.now(), ratings, qualiFormat: t.qualiFormat, raceFormat: t.raceFormat, templateYear: t.year, ...(t.series ? { series: t.series } : {}),
  };
  return { season, drivers: outDrivers, teams: outTeams };
}

export interface LibraryItem {
  key: string; year: number; name: string; teams: number; drivers: number; races: number;
  champion: string | null; constructorChampion: string | null; qualiFormat: string; raceFormat: string;
  grid: { team: string; color: string; engine: string; drivers: string[] }[];
  calendar: { name: string; date: string; sprint: boolean; cancelled: boolean }[];
  search: string; hasResults: boolean; series?: string;
  build: (d: Record<string, Driver>, t: Record<string, Team>) => Built;
}

function from(t: SeasonTemplate): LibraryItem {
  const grid = t.teams.map((x) => ({ team: x[2], color: x[6], engine: x[4], drivers: x[8].map((d) => d[0]) }));
  return {
    key: `${t.series ? norm(t.series).replace(/\W/g, "") : "t"}${t.year}`, year: t.year, name: t.name, teams: t.teams.length, drivers: t.teams.reduce((a, x) => a + x[8].length, 0) + (t.extraDrivers?.length ?? 0),
    races: t.races.filter((r) => !r[5]).length, champion: t.champion, constructorChampion: t.constructorChampion, qualiFormat: t.qualiFormat, raceFormat: t.raceFormat,
    grid, calendar: t.races.map((r) => ({ name: r[0], date: r[3], sprint: !!r[4], cancelled: !!r[5] })),
    search: norm([t.series ?? "formula 1 f1", t.year, t.champion, t.constructorChampion, ...grid.flatMap((g) => [g.team, ...g.drivers]), ...(t.extraDrivers ?? []).map((d) => d[0])].join(" ")),
    hasResults: false, series: t.series, build: (d, tm) => buildTemplate(t, d, tm),
  };
}

function item2006(): LibraryItem {
  const s = build2006();
  const D = Object.fromEntries(SEED_DRIVERS.map((d) => [d.id, d]));
  const T = Object.fromEntries(SEED_TEAMS.map((t) => [t.id, t]));
  const grid = s.teamIds.map((id) => ({ team: T[id].constructor, color: T[id].color, engine: T[id].engine, drivers: s.entries.filter((e) => e.teamId === id).map((e) => D[e.driverId].name) }));
  return {
    key: "t2006", year: 2006, name: "2006 Formula 1 World Championship", teams: s.teamIds.length, drivers: s.entries.length, races: s.races.length,
    champion: "Fernando Alonso", constructorChampion: "Renault", qualiFormat: "Knockout Q1/Q2/Q3, Q3 on race fuel", raceFormat: "305 km Grand Prix, V8 engines",
    grid, calendar: s.races.map((r) => ({ name: r.name, date: r.date, sprint: false, cancelled: false })),
    search: norm(["2006 alonso renault", ...grid.flatMap((g) => [g.team, ...g.drivers])].join(" ")), hasResults: true,
    build: () => ({ season: { ...build2006(), id: uid(), createdAt: Date.now(), templateYear: 2006, ratings: {
      teams: Object.fromEntries(s.teamIds.map((id) => [id, teamPreset(({ renault: "Dominant", ferrari: "Dominant", mclaren: "Front-runner", honda: "Upper midfield", bmw: "Midfield", toyota: "Midfield", redbull: "Lower midfield", williams: "Lower midfield", tororosso: "Backmarker", midland: "Backmarker", superaguri: "Backmarker" } as Record<string, string>)[id] ?? "Midfield")])),
      drivers: {}, form: {} } }, drivers: SEED_DRIVERS, teams: SEED_TEAMS }),
  };
}

export function libraryItems(): LibraryItem[] {
  return [...LIBRARY.map(from), item2006()].sort((a, b) => b.year - a.year);
}
export const searchNorm = norm;
import { T2004, T2005, T2007, T2008, T2009 } from "./data-2000s";
export const LIBRARY: SeasonTemplate[] = [
  T2026, T2025, T2024,
  M.T2023, M.T2022, M.T2021, M.T2020, M.T2019, M.T2018, M.T2017, M.T2016, M.T2015, M.T2014, M.T2013, M.T2012, M.T2011, M.T2010,
  T2009, T2008, T2007, T2005, T2004,
  N.T2003, N.T2002, N.T2001, N.T2000, N.T1999, N.T1998, N.T1997,
  A.T1996, A.T1995, A.T1994, A.T1993, A.T1992, A.T1991, A.T1990,
  MGP2006, FE2017,
];
