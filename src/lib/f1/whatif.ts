import { computeSeason, isRaceDone } from "./compute";
import { uid } from "./format";
import { POINTS_PRESETS } from "./points";
import type { DnfCause, Race, Result, ResultEdit, Scenario, Season } from "./types";

/**
 * What-If engine. A scenario rewrites the classification of a finished season (restoring DNFs to the place the car was
 * running, adding hand-made result edits, changing the points system or dropping races and drivers) and the analysis
 * helpers measure what each change is worth. The real season is never touched.
 */

export type Session = "race" | "sprint";
export const DNF_CAUSES: DnfCause[] = ["mechanical", "driver", "collision", "unknown"];
export const CAUSE_LABEL: Record<DnfCause, string> = { mechanical: "Mechanical", driver: "Driver error", collision: "Collision", unknown: "Other" };

export const dnfKey = (raceId: string, session: Session, driverId: string) => `${raceId}:${session}:${driverId}`;

/** Groups a retirement reason: collisions first (a collision is not "driver error" for what-if purposes), then crashes and spins, then the car. */
export function dnfCause(r: Pick<Result, "reason" | "time">): DnfCause {
  const t = `${r.reason ?? ""} ${r.time ?? ""}`;
  if (/collision|contact|clash|tangle|hit by|debris from/i.test(t)) return "collision";
  if (/crash|spin|error|accident|mistake|wall|barrier|off[- ]track|lock[- ]?up|went off/i.test(t)) return "driver";
  if (/engine|gearbox|hydraul|electr|power unit|brake|suspens|puncture|tyre|tire|fuel|oil|water|cool|overheat|turbo|transmission|clutch|driveshaft|mechanical|technical|fire|wheel|battery|exhaust|radiator|vibration|ers|mgu|pump|leak|failure/i.test(t)) return "mechanical";
  return "unknown";
}

const sessionResults = (r: Race, s: Session) => (s === "race" ? r.results : r.sprintResults);

// ------------------------------------------------------------------ the DNF register

export interface DnfRow {
  key: string; raceId: string; raceName: string; round: number; country: string; session: Session;
  driverId: string; cause: DnfCause; reason: string;
  /** Lap the car retired on, when the simulator recorded it. */
  lap: number | null;
  /** Place the car was running when it stopped. */
  runPos: number;
  /** "known" comes from a simulated race; "estimated" is a best guess from grid slot, form and distance covered. */
  posSource: "known" | "estimated";
  /** Number of classified finishers, which caps where a restored car can finish (finishers + 1). */
  finishers: number;
}

/** Best guess at a retired car's running position when it was not recorded: grid slot early on, season form later. */
function estimatePos(season: Season, race: Race, session: Session, r: Result, finishers: number): number {
  const rs = sessionResults(race, session);
  const total = Math.max(0, ...rs.filter((x) => x.status === "FIN").map((x) => x.laps ?? 0));
  const frac = total > 0 && r.laps != null ? Math.max(0, Math.min(1, r.laps / total)) : 0.5;
  const classified: number[] = [];
  season.races.forEach((o) => {
    if (o.id === race.id) return;
    const list = sessionResults(o, session);
    const i = list.findIndex((x) => x.driverId === r.driverId && x.status === "FIN");
    if (i >= 0) classified.push(i + 1);
  });
  const avg = classified.length >= 2 ? classified.reduce((a, b) => a + b, 0) / classified.length : null;
  const guess = r.grid != null && avg != null ? r.grid * (1 - frac) + avg * frac : r.grid ?? avg ?? Math.ceil((finishers + 1) / 2);
  return Math.max(1, Math.min(finishers + 1, Math.round(guess)));
}

/** Every retirement in the season (main races and sprints), with where the car was running. */
export function dnfRows(season: Season): DnfRow[] {
  const rows: DnfRow[] = [];
  season.races.forEach((race, i) => {
    if (!isRaceDone(race)) return;
    (["race", "sprint"] as Session[]).forEach((session) => {
      const rs = sessionResults(race, session);
      const finishers = rs.filter((x) => x.status === "FIN").length;
      rs.forEach((r) => {
        if (r.status !== "DNF") return;
        const known = typeof r.runPos === "number" && r.runPos > 0;
        rows.push({
          key: dnfKey(race.id, session, r.driverId), raceId: race.id, raceName: race.name, round: i + 1, country: race.country, session,
          driverId: r.driverId, cause: dnfCause(r), reason: r.reason ?? r.time ?? "DNF", lap: r.dnfLap ?? null,
          runPos: known ? Math.min(r.runPos!, finishers + 1) : estimatePos(season, race, session, r, finishers), posSource: known ? "known" : "estimated", finishers,
        });
      });
    });
  });
  return rows;
}

// ------------------------------------------------------------------ rewriting a classification

/**
 * Puts `inserts` into a classification and applies `retires`. Finishers keep their order; a restored or moved driver is
 * inserted at his target place (everyone behind moves down one), then the remaining DNFs follow.
 */
export function reclassify(results: Result[], inserts: { driverId: string; pos: number }[], retires: string[] = []): Result[] {
  const moving = new Set([...inserts.map((x) => x.driverId), ...retires]);
  const byId = new Map(results.map((r) => [r.driverId, r]));
  const fin = results.filter((r) => r.status === "FIN" && !moving.has(r.driverId));
  const dnf = results.filter((r) => r.status !== "FIN" && !moving.has(r.driverId));
  const lead = Math.max(0, ...results.filter((r) => r.status === "FIN").map((r) => r.laps ?? 0));
  const retired = retires.flatMap((id) => (byId.get(id) ? [{ ...byId.get(id)!, status: "DNF" as const, reason: "What-if retirement", time: "What-if retirement", pointsOverride: null, fastestLap: false }] : []));
  [...inserts].sort((a, b) => a.pos - b.pos).forEach(({ driverId, pos }) => {
    const r = byId.get(driverId);
    if (!r) return;
    const restored: Result = { ...r, status: "FIN", time: "What-if", laps: r.status === "FIN" ? r.laps : lead || r.laps, pointsOverride: r.status === "FIN" ? r.pointsOverride : null };
    fin.splice(Math.max(0, Math.min(fin.length, pos - 1)), 0, restored);
  });
  return [...fin, ...retired, ...dnf];
}

/** Is this DNF put back by the scenario, and at which place (0 = where it was running)? */
export function restoreTarget(sc: Scenario, row: Pick<DnfRow, "key" | "cause">): number | null {
  const explicit = sc.restore?.[row.key];
  if (explicit != null) return explicit;
  if ((sc.noDnf || sc.restoreCauses?.includes(row.cause)) && !sc.keep?.includes(row.key)) return 0;
  return null;
}

/** The scenario with everything about DNFs and edits removed: the baseline the analysis measures against. */
export const baseOf = (sc: Scenario): Scenario => ({ ...sc, noDnf: false, restoreCauses: [], restore: {}, keep: [], edits: [] });

/** A copy of the season as the scenario would have had it. */
export function applyScenario(season: Season, sc: Scenario): Season {
  const s = structuredClone(season);
  if (sc.preset && POINTS_PRESETS[sc.preset]) s.points = structuredClone(POINTS_PRESETS[sc.preset]);
  const rows = new Map(dnfRows(season).map((r) => [r.key, r]));
  s.races.forEach((race) => {
    if (sc.excludedRaces.includes(race.id)) race.status = "cancelled";
    (["race", "sprint"] as Session[]).forEach((session) => {
      const original = session === "race" ? race.results : race.sprintResults;
      const list = original.filter((x) => !sc.excludedDrivers.includes(x.driverId));
      const edits = session === "race" ? (sc.edits ?? []).filter((e) => e.raceId === race.id && !sc.excludedDrivers.includes(e.driverId)) : [];
      const edited = new Set(edits.map((e) => e.driverId));
      const inserts: { driverId: string; pos: number }[] = [], retires: string[] = [];
      list.forEach((r) => {
        if (edited.has(r.driverId) || r.status !== "DNF") return;
        const row = rows.get(dnfKey(race.id, session, r.driverId));
        const target = row && restoreTarget(sc, row);
        // The place he was running is counted with every car in the field. Removed drivers who were ahead of him
        // (they finished in the places up to his) no longer take up a place, so he moves up by that many.
        const ahead = row ? original.filter((x, i) => sc.excludedDrivers.includes(x.driverId) && x.status === "FIN" && i + 1 <= row.runPos).length : 0;
        if (row && target != null) inserts.push({ driverId: r.driverId, pos: target > 0 ? target : Math.max(1, row.runPos - ahead) });
      });
      edits.forEach((e) => {
        if (e.kind === "finish") inserts.push({ driverId: e.driverId, pos: Math.max(1, e.position ?? 1) });
        else if (list.some((r) => r.driverId === e.driverId && r.status === "FIN")) retires.push(e.driverId);
      });
      const out = inserts.length || retires.length ? reclassify(list, inserts, retires) : list;
      if (session === "race") race.results = out; else race.sprintResults = out;
    });
  });
  if (sc.noFastestLap) s.points.fastestLap = 0;
  return s;
}

// ------------------------------------------------------------------ measuring the change

export interface Standing { id: string; points: number }
const standings = (s: Season): Standing[] => computeSeason(s).driverStandings.map((d) => ({ id: d.id, points: d.points }));
const pointsOf = (st: Standing[], id: string) => st.find((d) => d.id === id)?.points ?? 0;

export interface Title { champion: string | null; margin: number }
export function titleOf(st: Standing[]): Title { return { champion: st[0]?.id ?? null, margin: st.length > 1 ? st[0].points - st[1].points : st[0]?.points ?? 0 }; }

export interface LedgerRow extends DnfRow {
  /** Points the driver would gain if only this DNF were restored (at the place he was running). */
  ownGain: number;
  /** Points the other drivers would lose in exchange. */
  othersLoss: number;
  /** Who leads the championship, and by how much, if only this DNF were restored. */
  title: Title;
  /** True when restoring this DNF alone changes who wins the championship. */
  flipsTitle: boolean;
}

/** Everything each retirement cost, measured against the scenario's own points system and race selection. */
export function dnfLedger(season: Season, sc: Scenario): LedgerRow[] {
  const base = baseOf(sc);
  const st0 = standings(applyScenario(season, base)), t0 = titleOf(st0);
  return dnfRows(season).filter((r) => !sc.excludedRaces.includes(r.raceId) && !sc.excludedDrivers.includes(r.driverId)).map((row) => {
    const st = standings(applyScenario(season, { ...base, restore: { [row.key]: 0 } }));
    const t = titleOf(st);
    const othersLoss = st0.reduce((sum, d) => (d.id === row.driverId ? sum : sum + Math.max(0, d.points - pointsOf(st, d.id))), 0);
    return { ...row, ownGain: pointsOf(st, row.driverId) - pointsOf(st0, row.driverId), othersLoss, title: t, flipsTitle: t.champion !== t0.champion };
  });
}

export interface LuckRow {
  driverId: string; dnfs: number; byCause: Record<DnfCause, number>;
  /** Points actually scored in the scenario's baseline. */
  actual: number;
  /** Points he lost to his own retirements. */
  lost: number;
  /** Points he gained because rivals retired in front of him. */
  inherited: number;
  /** inherited − lost: positive means the season ran in his favour. */
  net: number;
  /** Points if nobody had ever retired. */
  perfect: number;
}

/** Luck per driver: what his own DNFs cost, minus what other people's DNFs handed him. */
export function luckTable(season: Season, sc: Scenario): LuckRow[] {
  const base = baseOf(sc);
  const rows = dnfRows(season).filter((r) => !sc.excludedRaces.includes(r.raceId) && !sc.excludedDrivers.includes(r.driverId));
  const st0 = standings(applyScenario(season, base));
  const restoring = (pred: (r: DnfRow) => boolean) => Object.fromEntries(rows.filter(pred).map((r) => [r.key, 0]));
  const perfect = standings(applyScenario(season, { ...base, restore: restoring(() => true) }));
  return st0.map(({ id, points }) => {
    const mine = rows.filter((r) => r.driverId === id);
    const own = standings(applyScenario(season, { ...base, restore: restoring((r) => r.driverId === id) }));
    const others = standings(applyScenario(season, { ...base, restore: restoring((r) => r.driverId !== id) }));
    const lost = pointsOf(own, id) - points, inherited = points - pointsOf(others, id);
    const byCause = { mechanical: 0, driver: 0, collision: 0, unknown: 0 } as Record<DnfCause, number>;
    mine.forEach((r) => byCause[r.cause]++);
    return { driverId: id, dnfs: mine.length, byCause, actual: points, lost, inherited, net: inherited - lost, perfect: pointsOf(perfect, id) };
  });
}

export interface SystemRow { name: string; champion: string | null; margin: number }
/** Who would be champion under each built-in points system, keeping the scenario's other rules. */
export function championsBySystem(season: Season, sc: Scenario): SystemRow[] {
  return [["", "Season's own"], ...Object.keys(POINTS_PRESETS).filter((k) => k !== "Custom").map((k) => [k, k])].map(([preset, name]) => {
    const t = titleOf(standings(applyScenario(season, { ...sc, preset })));
    return { name, champion: t.champion, margin: t.margin };
  });
}

// ------------------------------------------------------------------ the title race, round by round

export interface TitleRace {
  rounds: { round: number; name: string }[];
  /** The drivers worth plotting: the scenario's top three and the real champion. */
  contenders: string[];
  /** Cumulative points after each round, real season and scenario. */
  real: Record<string, number[]>;
  alt: Record<string, number[]>;
  realLeader: (string | null)[];
  altLeader: (string | null)[];
  /** Rounds after which the scenario's championship leader is not the real leader. */
  divergent: number[];
  /** Rounds after which the scenario's lead changes hands. */
  leadChanges: number[];
}

/** Championship standings after every round for the real season and for the scenario, to see when the title would have moved. */
export function titleRace(season: Season, sc: Scenario): TitleRace {
  // The scenario is applied once to the whole season, then both versions are cut round by round, so a restored DNF is
  // placed the same way in every round's standings.
  const altFull = applyScenario(season, sc);
  const done = season.races.map((r, i) => ({ r, i })).filter(({ r }) => isRaceDone(r));
  const cut = (s: Season, n: number): Season => ({ ...s, races: s.races.slice(0, n) });
  const realSt = done.map(({ i }) => standings(cut(season, i + 1))), altSt = done.map(({ i }) => standings(cut(altFull, i + 1)));
  const finalAlt = altSt[altSt.length - 1] ?? [], finalReal = realSt[realSt.length - 1] ?? [];
  const contenders = [...new Set([...finalAlt.slice(0, 3).map((d) => d.id), ...(finalReal[0] ? [finalReal[0].id] : [])])];
  const track = (st: Standing[][]) => Object.fromEntries(contenders.map((id) => [id, st.map((x) => pointsOf(x, id))]));
  const leader = (st: Standing[]) => (st[0] && st[0].points > 0 ? st[0].id : null);
  const realLeader = realSt.map(leader), altLeader = altSt.map(leader);
  return {
    rounds: done.map(({ r, i }) => ({ round: i + 1, name: r.name })), contenders, real: track(realSt), alt: track(altSt), realLeader, altLeader,
    divergent: done.flatMap(({ i }, k) => (altLeader[k] !== realLeader[k] ? [i + 1] : [])),
    leadChanges: done.flatMap(({ i }, k) => (k > 0 && altLeader[k] !== altLeader[k - 1] ? [i + 1] : [])),
  };
}

// ------------------------------------------------------------------ scenario editing helpers

export const newScenario = (n: number, over: Partial<Scenario> = {}): Scenario => ({
  id: uid(), name: `Scenario ${n}`, preset: "", excludedRaces: [], excludedDrivers: [], noDnf: false, noFastestLap: false, restoreCauses: [], restore: {}, keep: [], edits: [], ...over,
});

/** Restore (or stop restoring) one DNF. Works whether the DNF is covered by a cause switch or restored individually. */
export function setRestored(sc: Scenario, row: Pick<DnfRow, "key" | "cause">, on: boolean) {
  sc.restore ??= {}; sc.keep ??= [];
  delete sc.restore[row.key];
  const byCause = sc.noDnf || !!sc.restoreCauses?.includes(row.cause);
  if (on) { sc.keep = sc.keep.filter((k) => k !== row.key); if (!byCause) sc.restore[row.key] = 0; }
  else if (byCause && !sc.keep.includes(row.key)) sc.keep.push(row.key);
}

/** Restore a finishing place other than "where he was running". */
export function setRestorePlace(sc: Scenario, row: Pick<DnfRow, "key">, pos: number) { (sc.restore ??= {})[row.key] = pos; sc.keep = (sc.keep ?? []).filter((k) => k !== row.key); }

export function toggleCause(sc: Scenario, cause: DnfCause) {
  const on = sc.restoreCauses ?? [];
  sc.noDnf = false;
  sc.restoreCauses = on.includes(cause) ? on.filter((c) => c !== cause) : [...on, cause];
}

export const clearRestores = (sc: Scenario) => { sc.noDnf = false; sc.restoreCauses = []; sc.restore = {}; sc.keep = []; };

/** Restore every retirement of one driver ("fix his luck"). */
export function fixDriverLuck(sc: Scenario, rows: DnfRow[], driverId: string) { rows.filter((r) => r.driverId === driverId).forEach((r) => setRestored(sc, r, true)); }

export function addEdit(sc: Scenario, e: Omit<ResultEdit, "id">) {
  sc.edits = [...(sc.edits ?? []).filter((x) => !(x.raceId === e.raceId && x.driverId === e.driverId)), { ...e, id: uid() }];
}

/** Drivers who took part in a race, in classification order (for the edit form). */
export const raceDrivers = (race: Race) => race.results.map((r) => r.driverId);
