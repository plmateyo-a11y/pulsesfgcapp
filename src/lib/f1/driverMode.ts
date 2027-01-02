import { computeSeason, lineup } from "./compute";
import { uid } from "./format";
import { afterCareerRace, ensureDepth } from "./careerDepth";
import { afterDevelopmentRace, carryDevelopment, ensureDevelopment, trainActivity } from "./careerDevelopment";
import { DEFAULT_SETTINGS, DRIVER_ERR, defaultConditions, driverR, ensureRatings, simulateWeekend, type SimSettings } from "./sim";
import type { CareerWeekendDecision, DriverCareer, Season, TrainingAttribute } from "./types";

export const TRAIN_COST = 3;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Fresh copy of a season with all results wiped, ready for a career. */
export function careerSeasonCopy(src: Season, name: string): Season {
  const c = structuredClone(src);
  c.id = uid(); c.name = name; c.createdAt = Date.now();
  delete c.scenarios; delete c.career;
  c.races.forEach((r) => { r.id = uid(); r.results = []; r.sprintResults = []; r.quali = []; delete r.summary; if (r.status !== "cancelled") r.status = "scheduled"; });
  c.transfers = c.transfers.map((t) => ({ ...t, id: uid() }));
  return c;
}

/** Put the player in the chosen team, replacing the team's second driver if needed. */
export function placeDriver(s: Season, driverId: string, teamId: string) {
  const mine = s.entries.find((e) => e.driverId === driverId);
  if (mine?.teamId === teamId) return;
  s.transfers = s.transfers.filter((t) => t.driverId !== driverId);
  const team = s.entries.filter((e) => e.teamId === teamId && e.driverId !== driverId);
  const out = team[team.length - 1];
  if (out) out.teamId = mine?.teamId ?? null;
  if (mine) mine.teamId = teamId; else s.entries.push({ driverId, teamId });
  s.entries = s.entries.filter((e) => e.teamId !== null || e.driverId === driverId);
}

export function startCareer(s: Season, driverId: string, teamId: string, totalSeasons: number, base?: number, age?: number) {
  placeDriver(s, driverId, teamId);
  const r = ensureRatings(s);
  if (base != null) r.drivers[driverId] = { qualiPace: base, racePace: base, consistency: base - 4, overtaking: base, defending: base, tires: base - 2, wet: base, starts: base, experience: 40, mistakeRate: 45 };
  s.driverMode = { id: uid(), driverId, seasonNumber: 1, totalSeasons, reputation: base != null ? 35 : 55, morale: 70, fitness: 80, developmentPoints: 4, weekend: {}, log: [`Season 1 of ${totalSeasons}: signed for the team`] };
  ensureDepth(s.driverMode);
  ensureDevelopment(s, age ?? (base != null ? 18 : undefined), [], age == null && base == null);
}

/** Rating adjustments a weekend's decisions give the player (applied only for that weekend). */
export function decisionEffect(d: CareerWeekendDecision, c: DriverCareer) {
  const fit = (c.fitness - 70) / 10, mood = (c.morale - 60) / 15;
  const q = { balanced: 0, attack: 3, safe: -2 }[d.qualifying];
  const race = { balanced: 0, attack: 2.5, defend: 0.5, conserve: -1.5 }[d.race];
  const mistakes = { balanced: 0, attack: 15, defend: 3, conserve: -12 }[d.race] + { balanced: 0, attack: 8, safe: -6 }[d.qualifying];
  return { qualiPace: q + fit + mood, racePace: race + fit + mood, mistakeRate: mistakes - fit * 2, tires: d.race === "conserve" ? 4 : d.race === "attack" ? -3 : 0, defending: d.race === "defend" ? 6 : 0 };
}

export function nextRace(s: Season) { return s.races.find((r) => r.status === "scheduled"); }

/** Play the next weekend with the player's decisions; updates career state. Mutates s. */
export function playWeekend(s: Season, d: CareerWeekendDecision, st: SimSettings = DEFAULT_SETTINGS, rng: () => number = Math.random) {
  const c = s.driverMode!; const race = nextRace(s);
  if (!race) return null;
  const development = ensureDevelopment(s);
  if (d.prep === "train") trainActivity(s, "simulator");
  const ratings = ensureRatings(s);
  ratings.form[c.driverId] = development.form;
  const orig = { ...driverR(s, c.driverId) };
  const eff = decisionEffect(d, c);
  const confidence = (development.confidence - 60) / 25;
  ratings.drivers[c.driverId] = { ...orig, qualiPace: clamp(orig.qualiPace + eff.qualiPace + confidence), racePace: clamp(orig.racePace + eff.racePace + confidence), consistency: clamp(orig.consistency + development.form + confidence), mistakeRate: clamp(orig.mistakeRate + eff.mistakeRate - confidence), tires: clamp(orig.tires + eff.tires), defending: clamp(orig.defending + eff.defending) };
  simulateWeekend(s, race, defaultConditions(race), st);
  ratings.drivers[c.driverId] = orig;
  const round = s.races.indexOf(race) + 1;
  const res = race.results.findIndex((r) => r.driverId === c.driverId);
  const row = race.results[res];
  const mate = lineup(s, round).find((x) => x.teamId === lineup(s, round).find((y) => y.driverId === c.driverId)?.teamId && x.driverId !== c.driverId);
  const mateIdx = mate ? race.results.findIndex((r) => r.driverId === mate.driverId) : -1;
  const finished = row?.status === "FIN";
  const beatMate = mateIdx < 0 || (res >= 0 && res < mateIdx && finished);
  const pos = finished ? res + 1 : null;
  c.reputation = clamp(c.reputation + (pos == null ? -2 : pos === 1 ? 5 : pos <= 3 ? 3 : pos <= 10 ? 1 : -0.5) + (beatMate ? 1 : -1) + (d.prep === "sponsor" ? 1.5 : 0));
  c.morale = clamp(c.morale + (pos == null ? -6 : pos <= 3 ? 6 : pos <= 10 ? 2 : -2) + (beatMate ? 2 : -3) + (d.prep === "rest" ? 4 : 0));
  c.fitness = clamp(c.fitness + (d.prep === "rest" ? 12 : d.prep === "train" ? -6 : -3) + (d.race === "attack" ? -3 : 0), 30, 100);
  c.weekend[race.id] = { ...d, prepApplied: true };
  c.log.unshift(`R${round} ${race.name}: ${pos ? `P${pos}` : row?.status ?? "no result"}${row?.reason ? ` (${row.reason})` : ""}${mate ? beatMate ? " · beat teammate" : " · behind teammate" : ""}`);
  const teamId = lineup(s, round).find((x) => x.driverId === c.driverId)?.teamId ?? null;
  const bestOf = (ids: (string | undefined)[]) => { const p = ids.map((id) => race.results.findIndex((r) => r.driverId === id && r.status === "FIN")).filter((i) => i >= 0); return p.length ? Math.min(...p) + 1 : null; };
  afterCareerRace(s, {
    race, round, teamId, pos, grid: row?.grid ?? null, dnf: !finished, error: !!row?.reason && DRIVER_ERR.includes(row.reason), beatMate,
    mateGap: mate && finished && mateIdx >= 0 && race.results[mateIdx].status === "FIN" ? Math.abs(mateIdx - res) : null,
    teamBest: bestOf([c.driverId, mate?.driverId]),
  }, rng);
  afterDevelopmentRace(s, race.id);
  return { race, pos, status: row?.status, beatMate };
}

/** Compatibility for older callers: bounded practice, never a purchased +1 upgrade. */
export function train(s: Season, attr: TrainingAttribute) {
  return trainActivity(s, attr === "qualiPace" || attr === "starts" ? "qualifying" : attr === "wet" ? "simulator" : attr === "consistency" ? "mental" : "racecraft");
}

/** Teams willing to sign the player, best car first; better teams need more reputation. */
export function contractOffers(s: Season, rep: number, interest: Record<string, number> = {}, marketValue = 50) {
  const st = computeSeason(s);
  const order = st.teamStandings.map((t) => t.id);
  const current = s.entries.find((e) => e.driverId === s.driverMode?.driverId)?.teamId;
  // A strong market value raises your standing; a team that is chasing you lowers the bar for that team.
  const standing = rep + (marketValue - 50) * 0.2;
  return order.filter((id, i) => id === current || standing + (interest[id] ?? 0) * 0.3 >= 85 - (i / Math.max(1, order.length - 1)) * 70);
}

/**
 * Carry the player into a freshly built next season: seat them, age and develop their ratings, and roll the career forward.
 * `moved` overrides the team-change check when team ids differ between seasons but the team is really the same.
 */
export function carryPlayerForward(n: Season, s: Season, teamId: string, moved?: boolean) {
  const c = s.driverMode!;
  const st = computeSeason(s);
  const pos = st.driverStandings.findIndex((x) => x.id === c.driverId) + 1;
  const oldTeam = lineup(s, Math.max(1, s.races.length)).find((x) => x.driverId === c.driverId)?.teamId;
  // Part of what the garage built stays in the car when the regulations roll over (50% of this season's team-wide parts).
  const kept = (s.upgrades ?? []).filter((u) => u.teamId === oldTeam && !u.driverId);
  const nr = ensureRatings(n);
  if (oldTeam && kept.length && nr.teams[oldTeam]) {
    const t = { ...nr.teams[oldTeam] };
    kept.forEach((u) => { t.qualiPace = clamp(t.qualiPace + u.qualiPace * 0.5); t.racePace = clamp(t.racePace + u.racePace * 0.5); t.straight = clamp(t.straight + (u.straight ?? 0) * 0.5); t.cornering = clamp(t.cornering + (u.cornering ?? 0) * 0.5); t.reliability = clamp(t.reliability + (u.reliability ?? 0) * 0.5); });
    nr.teams[oldTeam] = t;
  }
  n.upgrades = [];
  placeDriver(n, c.driverId, teamId);
  const changed = moved ?? teamId !== s.entries.find((e) => e.driverId === c.driverId)?.teamId;
  const dep = ensureDepth(structuredClone(c));
  n.driverMode = { ...structuredClone(c), seasonNumber: c.seasonNumber + 1, weekend: {}, morale: clamp(c.morale + (changed ? 10 : 0)), fitness: 85,
    status: "equal", press: null, politics: dep.politics * 0.5, teamMorale: changed ? 60 : dep.teamMorale, marketValue: dep.marketValue,
    interest: Object.fromEntries(Object.entries(dep.interest).map(([k, v]) => [k, v * 0.5] as const).filter(([, v]) => v >= 1)),
    rd: { ...dep.rd, delivered: 0, lastTokens: 0 }, log: [`Season ${c.seasonNumber + 1}: ${changed ? "moved team" : "stayed with the team"} after finishing P${pos || "—"}`, ...c.log.slice(0, 30)] };
  carryDevelopment(n, s);
}

/** Build the next career season from the finished one, optionally moving team. */
export function nextCareerSeason(s: Season, teamId: string): Season {
  const c = s.driverMode!;
  const n = careerSeasonCopy(s, `${s.name.replace(/ · S\d+$/, "")} · S${c.seasonNumber + 1}`);
  n.year = s.year + 1;
  n.entries.forEach((e) => { const t = lineup(s, s.races.length).find((x) => x.driverId === e.driverId); if (t) e.teamId = t.teamId; });
  n.transfers = [];
  carryPlayerForward(n, s, teamId);
  return n;
}
