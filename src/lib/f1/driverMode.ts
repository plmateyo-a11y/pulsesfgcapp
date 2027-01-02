import { computeSeason, isRaceDone, lineup } from "./compute";
import { ensureContract, marketTick, offerTerms, seasonReview } from "./careerMarket";
import { uid } from "./format";
import { afterCareerRace, ensureDepth } from "./careerDepth";
import { DEFAULT_SETTINGS, DRIVER_ERR, defaultConditions, driverR, ensureRatings, simulateWeekend, type SimSettings } from "./sim";
import type { CareerWeekendDecision, ContractOffer, DriverCareer, Race, Season, TrainingAttribute } from "./types";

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

export function startCareer(s: Season, driverId: string, teamId: string, totalSeasons: number, base?: number) {
  placeDriver(s, driverId, teamId);
  const r = ensureRatings(s);
  if (base != null) r.drivers[driverId] = { qualiPace: base, racePace: base, consistency: base - 4, overtaking: base, defending: base, tires: base - 2, wet: base, starts: base, experience: 40, mistakeRate: 45 };
  s.driverMode = { id: uid(), driverId, seasonNumber: 1, totalSeasons, reputation: base != null ? 35 : 55, morale: 70, fitness: 80, developmentPoints: 4, weekend: {}, log: [`Season 1 of ${totalSeasons}: signed for the team`] };
  ensureDepth(s.driverMode);
  s.driverMode.processed = [];
  ensureContract(s);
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
  syncCareer(s, rng); // apply anything simulated elsewhere first
  const c = s.driverMode!; const race = nextRace(s);
  if (!race) return null;
  const ratings = ensureRatings(s);
  const orig = { ...driverR(s, c.driverId) };
  const eff = decisionEffect(d, c);
  ratings.drivers[c.driverId] = { ...orig, qualiPace: clamp(orig.qualiPace + eff.qualiPace), racePace: clamp(orig.racePace + eff.racePace), mistakeRate: clamp(orig.mistakeRate + eff.mistakeRate), tires: clamp(orig.tires + eff.tires), defending: clamp(orig.defending + eff.defending) };
  const sim = simulateWeekend(s, race, defaultConditions(race), st);
  ratings.drivers[c.driverId] = orig;
  const out = recordCareerRace(s, race, d, rng);
  return { race, ...out, replay: sim?.r?.replay };
}

/**
 * Apply one completed race to the career (reputation, morale, press, R&D, market).
 * `d` is the weekend's decisions, or null when the race was simulated or entered outside the career screen.
 */
export function recordCareerRace(s: Season, race: Race, d: CareerWeekendDecision | null, rng: () => number = Math.random) {
  const c = s.driverMode!;
  c.processed = [...(c.processed ?? []), race.id];
  const round = s.races.indexOf(race) + 1;
  const res = race.results.findIndex((r) => r.driverId === c.driverId);
  const row = race.results[res];
  const mate = lineup(s, round).find((x) => x.teamId === lineup(s, round).find((y) => y.driverId === c.driverId)?.teamId && x.driverId !== c.driverId);
  const mateIdx = mate ? race.results.findIndex((r) => r.driverId === mate.driverId) : -1;
  const finished = row?.status === "FIN";
  const beatMate = mateIdx < 0 || (res >= 0 && res < mateIdx && finished);
  const pos = finished ? res + 1 : null;
  c.reputation = clamp(c.reputation + (pos == null ? -2 : pos === 1 ? 5 : pos <= 3 ? 3 : pos <= 10 ? 1 : -0.5) + (beatMate ? 1 : -1) + (d?.prep === "sponsor" ? 1.5 : 0));
  c.morale = clamp(c.morale + (pos == null ? -6 : pos <= 3 ? 6 : pos <= 10 ? 2 : -2) + (beatMate ? 2 : -3) + (d?.prep === "rest" ? 4 : 0));
  c.fitness = clamp(c.fitness + (d?.prep === "rest" ? 12 : d?.prep === "train" ? -6 : -3) + (d?.race === "attack" ? -3 : 0), 30, 100);
  c.developmentPoints += (d?.prep === "train" ? 3 : 1) + (pos != null && pos <= 10 ? 1 : 0);
  if (d) c.weekend[race.id] = { ...d, prepApplied: true };
  c.log.unshift(`R${round} ${race.name}: ${pos ? `P${pos}` : row?.status ?? "no result"}${row?.reason ? ` (${row.reason})` : ""}${mate ? beatMate ? " · beat teammate" : " · behind teammate" : ""}`);
  const teamId = lineup(s, round).find((x) => x.driverId === c.driverId)?.teamId ?? null;
  const bestOf = (ids: (string | undefined)[]) => { const p = ids.map((id) => race.results.findIndex((r) => r.driverId === id && r.status === "FIN")).filter((i) => i >= 0); return p.length ? Math.min(...p) + 1 : null; };
  afterCareerRace(s, {
    race, round, teamId, pos, grid: row?.grid ?? null, dnf: !finished, error: !!row?.reason && DRIVER_ERR.includes(row.reason), beatMate,
    mateGap: mate && finished && mateIdx >= 0 && race.results[mateIdx].status === "FIN" ? Math.abs(mateIdx - res) : null,
    teamBest: bestOf([c.driverId, mate?.driverId]),
  }, rng);
  marketTick(s, round, rng);
  return { pos, status: row?.status, beatMate };
}

/** Completed races the career has not accounted for yet, in calendar order. */
export function pendingRaces(s: Season): Race[] {
  const seen = s.driverMode?.processed;
  return s.driverMode && seen ? s.races.filter((r) => isRaceDone(r) && !seen.includes(r.id)) : [];
}

/**
 * Bring the career up to date with races simulated on other screens or typed in by hand. Each race counts once.
 * Careers saved before this existed start counting from now, so nothing is applied twice.
 */
export function syncCareer(s: Season, rng: () => number = Math.random) {
  const c = s.driverMode;
  if (!c) return 0;
  if (!c.processed) { c.processed = s.races.filter(isRaceDone).map((r) => r.id); ensureContract(s); return 0; }
  ensureContract(s);
  const pending = pendingRaces(s);
  pending.forEach((race, i) => {
    if (!race.results.some((r) => r.driverId === c.driverId)) { c.processed!.push(race.id); return; }
    recordCareerRace(s, race, null, rng);
    if (i < pending.length - 1) c.press = null; // only the latest race gets a press conference
  });
  return pending.length;
}

/** Simulate up to `count` weekends with the same approach. */
export function simulateAhead(s: Season, count: number, d: CareerWeekendDecision, st: SimSettings = DEFAULT_SETTINGS, rng: () => number = Math.random) {
  let n = 0;
  while (n < count && nextRace(s)) {
    const c = s.driverMode!;
    c.press = null; // skipping ahead is not snubbing the press
    // A tired driver takes the week off instead of repeating the gym until he is spent.
    playWeekend(s, c.fitness < 60 ? { ...d, prep: "rest" } : d, st, rng);
    n++;
  }
  return n;
}

/** The deals on the table once the season is over. A deal signed mid-season is the only one. */
export function seasonEndOffers(s: Season): ContractOffer[] {
  const c = s.driverMode!;
  const round = s.races.length;
  if (c.preSigned) return [c.preSigned];
  const dep = ensureDepth(structuredClone(c));
  const review = seasonReview(s), contract = c.contract;
  const mine = lineup(s, Math.max(1, round)).find((x) => x.driverId === c.driverId)?.teamId;
  const running = !!contract && contract.seasons > 1 && contract.teamId === mine;
  let ids = contractOffers(s, c.reputation, dep.interest, dep.marketValue);
  // A badly missed target ends the relationship when the deal is up, as long as somewhere else will have you.
  if (!running && review.missedBadly && ids.some((id) => id !== mine)) ids = ids.filter((id) => id !== mine);
  const make = (teamId: string): ContractOffer => {
    const tabled = c.offers?.find((o) => o.teamId === teamId);
    if (running && teamId === mine) return { ...contract!, id: `contract-${teamId}`, round, expires: round, underContract: true };
    return tabled ?? { ...offerTerms(s, teamId), id: `end-${teamId}`, round, expires: round };
  };
  if (mine && !ids.includes(mine) && (running || !ids.length)) ids = [mine, ...ids];
  return ids.map(make);
}

/** Spend development points on a permanent rating gain. Mutates s. */
export function train(s: Season, attr: TrainingAttribute) {
  const c = s.driverMode!;
  if (c.developmentPoints < TRAIN_COST) return false;
  const r = ensureRatings(s); const d = { ...driverR(s, c.driverId) };
  if (d[attr] >= 99) return false;
  d[attr] = clamp(d[attr] + 1, 0, 99); r.drivers[c.driverId] = d;
  c.developmentPoints -= TRAIN_COST;
  return true;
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
  const r = ensureRatings(n); const d = { ...driverR(n, c.driverId) };
  const age = Math.min(c.seasonNumber, 8);
  d.experience = clamp(d.experience + 8); d.racePace = clamp(d.racePace + (age < 6 ? 1 : -1), 0, 99); d.mistakeRate = clamp(d.mistakeRate - 3);
  r.drivers[c.driverId] = d;
  const changed = moved ?? teamId !== s.entries.find((e) => e.driverId === c.driverId)?.teamId;
  const dep = ensureDepth(structuredClone(c));
  n.driverMode = { ...structuredClone(c), seasonNumber: c.seasonNumber + 1, weekend: {}, morale: clamp(c.morale + (changed ? 10 : 0)), fitness: 85,
    status: "equal", press: null, politics: dep.politics * 0.5, teamMorale: changed ? 60 : dep.teamMorale, marketValue: dep.marketValue,
    interest: Object.fromEntries(Object.entries(dep.interest).map(([k, v]) => [k, v * 0.5] as const).filter(([, v]) => v >= 1)),
    rd: { ...dep.rd, delivered: 0, lastTokens: 0 }, offers: [], preSigned: null, processed: [], swapDone: false, log: [`Season ${c.seasonNumber + 1}: ${changed ? "moved team" : "stayed with the team"} after finishing P${pos || "—"}`, ...c.log.slice(0, 30)] };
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
