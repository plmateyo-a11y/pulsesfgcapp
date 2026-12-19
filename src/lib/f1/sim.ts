import type { DriverRatings, QualiRow, Race, Result, Season, TeamRatings, Upgrade } from "./types";
import { gridFromQuali, lineup, seasonTeamIds, syncGrid } from "./compute";

export const TEAM_RATING_KEYS: [keyof TeamRatings, string][] = [
  ["qualiPace", "Qualifying pace"], ["racePace", "Race pace"], ["straight", "Straight-line speed"], ["cornering", "Cornering"],
  ["tires", "Tire management"], ["reliability", "Reliability"], ["wet", "Wet weather"], ["devRate", "Development rate"], ["upgradePotential", "Upgrade potential"],
];
export const DRIVER_RATING_KEYS: [keyof DriverRatings, string][] = [
  ["qualiPace", "Qualifying"], ["racePace", "Race pace"], ["consistency", "Consistency"], ["overtaking", "Overtaking"], ["defending", "Defending"],
  ["tires", "Tire mgmt"], ["wet", "Wet skill"], ["starts", "Starts"], ["experience", "Experience"], ["mistakeRate", "Mistake rate"],
];

export const TEAM_PRESETS: Record<string, number> = {
  Dominant: 95, "Front-runner": 91, "Upper midfield": 86, Midfield: 82, "Lower midfield": 77, Backmarker: 70,
};
export const TIER_NAMES = Object.keys(TEAM_PRESETS);

export function teamPreset(name: string): TeamRatings {
  const b = TEAM_PRESETS[name] ?? 80;
  return { qualiPace: b + 1, racePace: b, straight: b, cornering: b, tires: b - 2, reliability: Math.min(98, b - 1), wet: b - 1, devRate: 75, upgradePotential: 75 };
}
export const defaultDriver = (base = 80): DriverRatings => ({
  qualiPace: base, racePace: base, consistency: base, overtaking: base, defending: base, tires: base, wet: base, starts: base, experience: base, mistakeRate: 25,
});

export const FORMS = [{ v: 3, label: "Hot streak" }, { v: 0, label: "Normal form" }, { v: -3, label: "Poor form" }];
export const formLabel = (v = 0) => (v > 1 ? "Hot streak" : v < -1 ? "Poor form" : "Normal form");

export function ensureRatings(season: Season) {
  season.ratings ??= { teams: {}, drivers: {}, form: {} };
  return season.ratings;
}
export const teamR = (s: Season, id: string) => s.ratings?.teams[id] ?? teamPreset("Midfield");
export const driverR = (s: Season, id: string) => s.ratings?.drivers[id] ?? defaultDriver();

/**
 * Realistic in-season development: upgrade packages arrive every 4 rounds,
 * teams further from the ~97 ceiling find more, each package yields less than
 * the last, and focus shifts to next year's car in the final quarter.
 */
export function developmentGain(r: TeamRatings, round: number, totalRounds: number) {
  let total = 0;
  const packages = Math.floor((round - 1) / 4);
  for (let k = 0; k < packages; k++) {
    const at = 1 + (k + 1) * 4;
    const pace = r.racePace + total;
    const headroom = Math.max(0, 97 - pace) / 25;
    let step = (0.3 + (r.devRate / 100) * 0.9) * (r.upgradePotential / 100) * headroom * Math.pow(0.85, k);
    if (at > totalRounds * 0.75) step *= 0.4;
    total += step;
  }
  return { race: total, quali: total * 1.1, tires: total * 0.3 };
}

/** Team ratings at a round including manual upgrades and automatic development. */
export function teamAt(s: Season, id: string, round: number, driverId?: string): TeamRatings {
  const r = { ...teamR(s, id) };
  const ups = (s.upgrades ?? []).filter((u) => u.teamId === id && u.round <= round && (u.until == null || round < u.until) && (!u.driverId || u.driverId === driverId));
  const apply = (u: Upgrade, k: number) => {
    r.qualiPace += u.qualiPace * k; r.racePace += u.racePace * k; r.straight += (u.straight ?? 0) * k; r.cornering += (u.cornering ?? 0) * k;
    r.reliability = Math.min(100, r.reliability + (u.reliability ?? 0) * k);
  };
  const mode0 = s.carMode ?? "live";
  const win = mode0 === "live" ? liveWindow(s, id, round) : null;
  // In live mode the car's pace is read from recent results. Parts only show up there gradually, so the share
  // the last few races have not yet reflected is added on top, and fades out as results catch up.
  if (!win) ups.forEach((u) => apply(u, 1));
  if (s.autoDevelopment) {
    const g = developmentGain(r, round, s.races.length || 20);
    r.qualiPace += g.quali; r.racePace += g.race; r.tires += g.tires;
  }
  const mode = s.carMode ?? "live";
  if (mode === "live") {
    const live = win?.pace ?? null;
    if (live != null) {
      const d = live - r.racePace; r.racePace += d; r.qualiPace += d; r.cornering += d * 0.6; r.straight += d * 0.6;
      ups.forEach((u) => {
        if (u.driverId) return apply(u, 1);
        const total = win!.weights.reduce((a, b) => a + b, 0), seen = win!.rounds.reduce((a, rd, i) => a + (rd >= u.round ? win!.weights[i] : 0), 0);
        apply(u, 1 - seen / total);
      });
    }
  } else if (mode !== "custom") {
    const k = mode === "equal" ? 0 : mode === "compressed" ? 0.5 : 1.5;
    for (const key of ["qualiPace", "racePace", "straight", "cornering", "tires", "reliability", "wet"] as const) r[key] = Math.min(100, Math.max(0, 85 + (r[key] - 85) * k));
  }
  return r;
}

const secs = (t?: string) => { if (!t) return NaN; const [m, x] = t.includes(":") ? t.split(":") : ["0", t]; return +m * 60 + +x; };

/** Map a qualifying gap to pole (%) to a pace rating: 0% → 98, 1% → 88, 2.5% → 75. */
export const deltaToPace = (pct: number) => Math.max(55, 98 - pct * 9.2);

/** Each team's best delta to pole (%) at one race, from lap times or, without them, grid positions. */
export function weekendDeltas(s: Season, race: Race, round: number): Record<string, number> {
  const ln = lineup(s, round);
  const teamOf = (d: string) => ln.find((x) => x.driverId === d)?.teamId;
  const out: Record<string, number> = {};
  const best = (q: QualiRow) => Math.min(...[q.q1, q.q2, q.q3].map(secs).filter((n) => n > 0));
  const timed = race.quali.map((q) => ({ id: q.driverId, t: best(q) })).filter((x) => isFinite(x.t));
  if (timed.length >= 2) {
    const pole = Math.min(...timed.map((x) => x.t));
    timed.forEach(({ id, t }) => { const tm = teamOf(id); if (!tm) return; const d = ((t - pole) / pole) * 100; if (d < 8) out[tm] = Math.min(out[tm] ?? 99, d); });
    return out;
  }
  const grid = race.quali.length ? race.quali.map((q, i) => [q.driverId, i + 1] as const) : race.results.filter((r) => r.grid).map((r) => [r.driverId, r.grid as number] as const);
  grid.forEach(([id, p]) => { const tm = teamOf(id); if (tm) out[tm] = Math.min(out[tm] ?? 99, (p - 1) * 0.14); });
  return out;
}

/** Live car pace entering a round: 50/30/20 rolling average of the last three weekends' delta to pole. */
/** The last (up to three) races a team's live pace is read from, newest first, with their weights. */
export function liveWindow(s: Season, teamId: string, round: number): { pace: number; rounds: number[]; weights: number[] } | null {
  const seen: number[] = [], rounds: number[] = [];
  for (let i = Math.min(round - 1, s.races.length) - 1; i >= 0 && seen.length < 3; i--) {
    const d = weekendDeltas(s, s.races[i], i + 1)[teamId];
    if (d != null) { seen.push(deltaToPace(d)); rounds.push(i + 1); }
  }
  if (!seen.length) return null;
  const weights = [0.5, 0.3, 0.2].slice(0, seen.length), tot = weights.reduce((a, b) => a + b, 0);
  return { pace: seen.reduce((a, v, i) => a + v * weights[i], 0) / tot, rounds, weights };
}
export function livePace(s: Season, teamId: string, round: number): number | null {
  return liveWindow(s, teamId, round)?.pace ?? null;
}

export interface Conditions {
  weather: "dry" | "wet" | "mixed"; speed: "high" | "medium" | "low"; overtaking: number; degradation: number; evolution: number; baseLap: number; laps: number;
  /** Track DNA: 0 = low-drag speed temple (Monza), 100 = max-downforce twisty (Monaco). Derived from `speed` when unset. */
  downforce?: number;
}
export interface SimSettings {
  randomness: number; driverInfluence: number; teamInfluence: number; reliability: number; weather: number; safetyCar: number; crash: number;
  /** 0–100, default 50: scales engine, gearbox and hydraulics DNF probability. */
  mechanicalDnf?: number;
  /** 0–100, default 50: scales crashes, spins, collision DNFs and qualifying mistakes. */
  driverErrorRate?: number;
  /** 0–100, default 50: scales slipstream/DRS strength against dirty-air drag. */
  overtakingEase?: number;
  /** 0–100, default 40: scales pit-crew blunders and slow-stop variance. */
  pitStopVariance?: number;
  /** 0–100, default 50: scales the Friday-to-Saturday setup window swing. */
  setupVolatility?: number;
}
export const DEFAULT_SETTINGS: SimSettings = { randomness: 50, driverInfluence: 50, teamInfluence: 70, reliability: 50, weather: 50, safetyCar: 40, crash: 30, mechanicalDnf: 50, driverErrorRate: 50, overtakingEase: 50, pitStopVariance: 40, setupVolatility: 50 };

const TRACKS: [RegExp, Partial<Conditions>][] = [
  [/monaco/i, { speed: "low", overtaking: 95, degradation: 25, baseLap: 72 }],
  [/monza/i, { speed: "high", overtaking: 30, degradation: 35, baseLap: 81 }],
  [/spa|francorchamps/i, { speed: "high", overtaking: 35, degradation: 50, baseLap: 105 }],
  [/silverstone/i, { speed: "high", overtaking: 45, degradation: 60, baseLap: 88 }],
  [/singapore|marina/i, { speed: "low", overtaking: 80, degradation: 50, baseLap: 92 }],
  [/hungaroring/i, { speed: "low", overtaking: 80, degradation: 55, baseLap: 78 }],
  [/baku/i, { speed: "high", overtaking: 35, degradation: 35, baseLap: 103 }],
  [/jeddah/i, { speed: "high", overtaking: 40, degradation: 35, baseLap: 90 }],
  [/vegas/i, { speed: "high", overtaking: 35, degradation: 30, baseLap: 94 }],
  [/suzuka/i, { speed: "medium", overtaking: 65, degradation: 65, baseLap: 91 }],
  [/zandvoort/i, { speed: "medium", overtaking: 80, degradation: 50, baseLap: 71 }],
  [/interlagos|carlos pace/i, { speed: "medium", overtaking: 35, degradation: 50, baseLap: 71 }],
  [/red bull ring|a1-ring|spielberg|österreichring/i, { speed: "medium", overtaking: 40, degradation: 45, baseLap: 66 }],
  [/albert park/i, { speed: "medium", overtaking: 55, degradation: 45, baseLap: 80 }],
  [/bahrain|sakhir/i, { speed: "medium", overtaking: 35, degradation: 75, baseLap: 92 }],
  [/catalunya|barcelona/i, { speed: "medium", overtaking: 70, degradation: 65, baseLap: 78 }],
  [/madrid/i, { speed: "medium", overtaking: 55, degradation: 40, baseLap: 92 }],
  [/villeneuve/i, { speed: "medium", overtaking: 40, degradation: 40, baseLap: 74 }],
  [/americas|austin/i, { speed: "medium", overtaking: 45, degradation: 60, baseLap: 96 }],
  [/rodr[ií]guez|mexico/i, { speed: "medium", overtaking: 50, degradation: 40, baseLap: 78 }],
  [/yas marina/i, { speed: "medium", overtaking: 55, degradation: 40, baseLap: 85 }],
  [/lusail|losail/i, { speed: "high", overtaking: 55, degradation: 70, baseLap: 83 }],
  [/shanghai/i, { speed: "medium", overtaking: 40, degradation: 55, baseLap: 94 }],
  [/miami/i, { speed: "medium", overtaking: 45, degradation: 50, baseLap: 90 }],
  [/imola|enzo e dino/i, { speed: "medium", overtaking: 80, degradation: 40, baseLap: 77 }],
  [/n[üu]rburgring/i, { speed: "medium", overtaking: 50, degradation: 45, baseLap: 90 }],
  [/hockenheim/i, { speed: "medium", overtaking: 40, degradation: 45, baseLap: 74 }],
  [/magny/i, { speed: "medium", overtaking: 60, degradation: 45, baseLap: 76 }],
  [/indianapolis/i, { speed: "high", overtaking: 35, degradation: 35, baseLap: 72 }],
  [/sepang/i, { speed: "medium", overtaking: 35, degradation: 70, baseLap: 95 }],
  [/istanbul/i, { speed: "medium", overtaking: 40, degradation: 55, baseLap: 88 }],
  [/fuji/i, { speed: "high", overtaking: 45, degradation: 40, baseLap: 78 }],
];

/** Track DNA: how much each venue rewards downforce (100) over low drag (0). */
const TRACK_DNA: [RegExp, number][] = [
  [/monaco/i, 100], [/hungaroring/i, 95], [/singapore|marina bay/i, 90], [/zandvoort/i, 80], [/rodr[ií]guez|mexico/i, 80],
  [/suzuka/i, 70], [/catalunya|barcelona/i, 70], [/imola|enzo e dino/i, 70], [/madrid/i, 70], [/interlagos|carlos pace/i, 65],
  [/silverstone/i, 65], [/magny/i, 65], [/lusail|losail/i, 65], [/americas|austin/i, 60], [/n[üu]rburgring/i, 60], [/istanbul/i, 60],
  [/villeneuve/i, 55], [/yas marina/i, 55], [/albert park/i, 55], [/shanghai/i, 55], [/bahrain|sakhir/i, 55], [/red bull ring|a1-ring|spielberg|österreichring/i, 55], [/sepang/i, 55],
  [/miami/i, 50], [/hockenheim/i, 50], [/fuji/i, 50], [/indianapolis/i, 40], [/spa|francorchamps/i, 30], [/jeddah/i, 30], [/baku/i, 25], [/vegas/i, 15], [/monza/i, 5],
];
const SPEED_DOWNFORCE = { high: 25, medium: 55, low: 85 } as const;
/** Downforce demand of the venue (0–100); falls back to the speed class when no explicit DNA is set. */
export const trackDownforce = (c: Pick<Conditions, "speed" | "downforce">) => clamp(c.downforce ?? SPEED_DOWNFORCE[c.speed], 0, 100);

export function defaultConditions(race: Race): Conditions {
  const m = TRACKS.find(([re]) => re.test(race.circuit) || re.test(race.name))?.[1] ?? {};
  const baseLap = m.baseLap ?? 88;
  const dna = TRACK_DNA.find(([re]) => re.test(race.circuit) || re.test(race.name))?.[1];
  const speed = m.speed ?? "medium";
  return { weather: "dry", speed, overtaking: 50, degradation: 50, evolution: 50, laps: Math.round(5450 / baseLap), ...m, baseLap, downforce: dna ?? SPEED_DOWNFORCE[speed] };
}

// --- helpers
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
export function lapStr(sec: number) {
  const m = Math.floor(sec / 60);
  return `${m}:${(sec - m * 60).toFixed(3).padStart(6, "0")}`;
}
function timeStr(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}:${String(m).padStart(2, "0")}:${(sec % 60).toFixed(3).padStart(6, "0")}`;
}

function wetness(c: Conditions) { return c.weather === "wet" ? 1 : c.weather === "mixed" ? 0.5 : 0; }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const jitter = (sd: number) => clamp(gauss(), -2, 2) * sd;
/** `setup` is each team's weekend setup-window swing in seconds (±0.25s at default randomness; positive = slower). */
interface WeekendForm { teams: Record<string, number>; drivers: Record<string, number>; setup: Record<string, number> }
export const SETUP_WINDOW = 0.25;
const weekendForms = new WeakMap<Race, WeekendForm>();
function newWeekendForm(s: Season, round: number, st: SimSettings): WeekendForm {
  const form: WeekendForm = { teams: {}, drivers: {}, setup: {} };
  const scale = st.randomness / 50;
  lineup(s, round).forEach((f) => {
    if (form.teams[f.teamId] === undefined) {
      form.teams[f.teamId] = jitter(0.13) * scale;
      // Nailing or missing the setup window moves both cars of a team together.
      const window = SETUP_WINDOW * ((st.setupVolatility ?? 50) / 50);
      form.setup[f.teamId] = clamp(jitter(window / 2) * scale, -window * Math.max(1, scale), window * Math.max(1, scale));
    }
    form.drivers[f.driverId] = jitter(0.07) * scale;
  });
  return form;
}

/** Qualifying leans harder on the driver than the race does: 70% car / 30% driver instead of 90 / 10. */
export const QUALI_TEAM_WEIGHT = 0.07, QUALI_DRIVER_WEIGHT = 0.03;
const RACE_TEAM_WEIGHT = 0.09, RACE_DRIVER_WEIGHT = 0.01;

/** Deterministic 0–1 hash so a team's car character is stable within a season. */
function hash01(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}
/**
 * Car character in rating points: positive = downforce-biased (strong at Monaco), negative = low-drag (strong at Monza).
 * A stable per-team, per-year character in ±8, plus any difference between the cornering and straight-line ratings (aero vs engine upgrades move it).
 */
export function carBias(t: TeamRatings, teamId: string, year: number) {
  return t.cornering - t.straight + (hash01(`${teamId}:${year}`) - 0.5) * 16;
}

/** Pace expressed in seconds, not a score mixed with arbitrary grid penalties. */
export function paceLoss(s: Season, driverId: string, teamId: string, round: number, c: Conditions, st: SimSettings, kind: "quali" | "race") {
  const t = teamAt(s, teamId, round, driverId);
  const d = driverR(s, driverId);
  const form = s.ratings?.form[driverId] ?? 0;
  const car = (kind === "quali" ? t.qualiPace : t.racePace) * 0.6 + ((t.straight + t.cornering) / 2) * 0.4;
  let drv = kind === "quali" ? d.qualiPace : d.racePace * 0.7 + d.tires * 0.15 + d.consistency * 0.15;
  const w = wetness(c) * (st.weather / 50);
  drv += w * (d.wet - 80) * 0.4;
  const carW = car + w * (t.wet - 80) * 0.15;
  const quali = kind === "quali";
  // Track DNA: a downforce-biased car gains on twisty circuits and loses on low-drag ones (and vice versa).
  const fit = (trackDownforce(c) - 50) / 50;
  const dna = carBias(t, teamId, s.year) * fit * 0.04 * (st.teamInfluence / 70);
  return (100 - clamp(carW, 0, 100)) * (quali ? QUALI_TEAM_WEIGHT : RACE_TEAM_WEIGHT) * (st.teamInfluence / 70)
    + (100 - clamp(drv, 60, 100)) * (quali ? QUALI_DRIVER_WEIGHT : RACE_DRIVER_WEIGHT) * (st.driverInfluence / 50) - form * 0.025 - dna;
}

export type QualiIncidentKind = "lockup" | "limits" | "traffic";
export interface QualiIncident { driverId: string; session: 1 | 2 | 3; kind: QualiIncidentKind; loss: number }
export const QUALI_INCIDENT_TEXT: Record<QualiIncidentKind, string> = { lockup: "locked up into a corner", limits: "had a lap deleted for track limits", traffic: "was held up by yellow flags and traffic" };
const INCIDENT_BASE = [0.04, 0.035, 0.022];

/** Chance that a driver's session is compromised: scales with mistake rate, consistency, wet weather, the crash slider and randomness (either at 0 = no mistakes). */
export function qualiIncidentChance(s: Season, driverId: string, session: 0 | 1 | 2, c: Conditions, st: SimSettings) {
  const d = driverR(s, driverId);
  return clamp(INCIDENT_BASE[session] * (0.5 + d.mistakeRate / 50) * (1.25 - d.consistency / 200) * (1 + wetness(c) * 1.2) * (st.crash / 30) * (st.randomness / 50) * ((st.driverErrorRate ?? 50) / 50), 0, 0.4);
}
function rollQualiIncident(): { kind: QualiIncidentKind; loss: number } {
  const r = Math.random(), u = Math.random();
  return r < 0.4 ? { kind: "lockup", loss: 0.2 + u * 0.5 } : r < 0.7 ? { kind: "limits", loss: 0.4 + u * 0.8 } : { kind: "traffic", loss: 0.5 + u * 1.1 };
}

export interface QualiSim { rows: QualiRow[]; times: Record<string, number[]>; incidents: QualiIncident[]; setup: Record<string, number> }

export function simulateQualifying(s: Season, race: Race, round: number, c: Conditions, st: SimSettings): QualiSim {
  const field = lineup(s, round);
  const n = field.length;
  const q2n = n > 10 ? Math.min(n, Math.round(n * 0.75)) : n;
  const q3n = Math.min(10, q2n);
  const times: Record<string, number[]> = {};
  const form = newWeekendForm(s, round, st);
  weekendForms.set(race, form);
  const incidents: QualiIncident[] = [];
  const lap = (id: string, team: string, session: number) => {
    const loss = paceLoss(s, id, team, round, c, st, "quali") + form.teams[team] + form.drivers[id] + (form.setup[team] ?? 0);
    let mistake = 0;
    if (Math.random() < qualiIncidentChance(s, id, session as 0 | 1 | 2, c, st)) {
      const hit = rollQualiIncident();
      mistake = hit.loss;
      incidents.push({ driverId: id, session: (session + 1) as 1 | 2 | 3, kind: hit.kind, loss: +hit.loss.toFixed(3) });
    }
    return Math.max(c.baseLap, c.baseLap + 0.5 + loss + mistake - (c.evolution / 100) * 0.08 * session
      + jitter(0.07) * (st.randomness / 50) + wetness(c) * c.baseLap * 0.1);
  };
  let pool = field.map((f) => ({ ...f, t: 0 }));
  const sessions = [n, q2n, q3n];
  const out: string[] = [];
  sessions.forEach((size, si) => {
    pool.forEach((p) => { p.t = lap(p.driverId, p.teamId, si); (times[p.driverId] ??= []).push(p.t); });
    pool.sort((a, b) => a.t - b.t);
    const next = si < 2 ? sessions[si + 1] : 0;
    const eliminated = pool.slice(next);
    out.unshift(...eliminated.map((e) => e.driverId));
    pool = pool.slice(0, next);
  });
  // out: built backwards per session; fix order: q3 order first, then q2 eliminated, then q1 eliminated
  const order: string[] = [];
  const byQ = (k: number) => Object.entries(times).filter(([, t]) => t.length === k + 1).sort((a, b) => a[1][k] - b[1][k]).map(([id]) => id);
  order.push(...byQ(2), ...byQ(1), ...byQ(0));
  const rows: QualiRow[] = order.map((id) => ({ driverId: id, q1: lapStr(times[id][0]), q2: times[id][1] ? lapStr(times[id][1]) : "", q3: times[id][2] ? lapStr(times[id][2]) : "", penalty: 0 }));
  return { rows, times, incidents, setup: form.setup };
}

const MECH = ["Engine", "Gearbox", "Hydraulics", "Electrical", "Power unit", "Brakes", "Suspension", "Puncture"];
export const DRIVER_ERR = ["Crash", "Collision", "Spin"];

export type Compound = "soft" | "medium" | "hard";
const TYRES = {
  soft: { rate: 0.115, life: 20, offset: -0.4 },
  medium: { rate: 0.075, life: 30, offset: 0 },
  hard: { rate: 0.05, life: 42, offset: 0.35 },
};
export function tyreLoss(compound: Compound, age: number, degradation: number) {
  const tyre = TYRES[compound];
  const life = tyre.life / (0.8 + degradation / 250);
  const rate = clamp(tyre.rate * (0.8 + degradation / 250), compound === "soft" ? 0.08 : compound === "medium" ? 0.05 : 0.03, compound === "soft" ? 0.15 : compound === "medium" ? 0.1 : 0.07);
  return tyre.offset + rate * age + Math.max(0, age - life) ** 2 * 0.06;
}
/** Time lost behind another car. Higher overtaking ease means a weaker dirty-air penalty (×1.8 at 0, ×1.0 at 50, ×0.2 at 100). */
export function dirtyAirLoss(gap: number, difficulty: number, st?: Pick<SimSettings, "overtakingEase">) {
  const drag = Math.max(0.2, 1.8 - ((st?.overtakingEase ?? 50) / 50) * 0.8);
  return gap >= 1 || gap < 0 ? 0 : (0.3 + clamp(difficulty, 0, 100) * 0.005) * (1 - gap * 0.25) * drag;
}
/** Pace advantage needed to pass. Higher overtaking ease lowers it by up to 0.3s (and raises it by up to 0.3s when low). */
export function passAdvantage(difficulty: number, drs: boolean, tyreAdvantage: number, st?: Pick<SimSettings, "overtakingEase">) {
  const base = difficulty >= 90 ? 2.4 : 0.5 + difficulty * 0.003 - (drs && tyreAdvantage > 0.2 ? 0.3 : 0);
  return st?.overtakingEase == null || st.overtakingEase === 50 ? base : Math.max(0.05, base - (st.overtakingEase - 50) * 0.006);
}
export interface LapSample { driverId: string; lap: number; time: number; compound: Compound; age: number; pit: boolean; stationary: number; pitLoss: number; neutralized: boolean }
/** One car in a lap snapshot. Retired cars stay in the frame (after the running order) with `out: true`. */
export interface FrameCar { id: string; elapsed: number; compound: Compound; age: number; pit: boolean; out: boolean }
/** The state of the race at the end of a lap; frame 0 is the starting grid. */
export interface LapFrame { lap: number; neutral: "sc" | "vsc" | null; cars: FrameCar[] }
export type RaceEvent =
  | { type: "pit"; lap: number; id: string; compound: Compound; stationary: number }
  | { type: "retire"; lap: number; id: string; reason: string; driverError: boolean }
  | { type: "pass"; lap: number; id: string; other: string; pos: number }
  | { type: "pitpass"; lap: number; id: string; other: string; pos: number; kind: "undercut" | "overcut" | "pit" }
  | { type: "sc"; lap: number; until: number }
  | { type: "vsc"; lap: number }
  | { type: "fastest"; lap: number; id: string; time: number };
/** Everything needed to replay a race lap by lap. Transient: it is not stored on the season. */
export interface RaceReplay { laps: number; baseLap: number; sprint: boolean; frames: LapFrame[]; events: RaceEvent[] }
export interface RaceSim { results: Result[]; safetyCars: number; incidents: string[]; diagnostics: { overtakes: number; vscs: number; laps: LapSample[] }; replay: RaceReplay }

export function simulateRace(s: Season, race: Race, round: number, c: Conditions, st: SimSettings, sprint = false): RaceSim {
  const field = lineup(s, round);
  const grid = gridFromQuali(race);
  const ordered = [...field].sort((a, b) => (grid.get(a.driverId) ?? 999) - (grid.get(b.driverId) ?? 999));
  const laps = Math.max(1, Math.round(sprint ? c.laps / 3 : c.laps));
  const w = wetness(c), randomScale = st.randomness / 50;
  const form = weekendForms.get(race) ?? newWeekendForm(s, round, st);
  const safetyCars = Number(Math.random() < clamp(st.safetyCar / 100 * 0.8 * (1 + w * 0.5) * (sprint ? 0.4 : 1), 0, 0.85));
  const vscs = Number(Math.random() < 0.1 * (sprint ? 0.4 : 1));
  const scLap = 2 + Math.floor(Math.random() * Math.max(1, laps - 6));
  const vscLap = 2 + Math.floor(Math.random() * Math.max(1, laps - 3));
  const incidents: string[] = [];
  const samples: LapSample[] = [];
  let overtakes = 0;
  const events: RaceEvent[] = [];
  const frames: LapFrame[] = [];
  const lastPit = new Map<string, number>();
  const outOrder: typeof cars = [];
  let globalBest = Infinity;
  const cars = ordered.map((f, gi) => {
    const t = teamAt(s, f.teamId, round), d = driverR(s, f.driverId);
    const roll = Math.random();
    const pMech = (0.012 + (100 - clamp(t.reliability, 0, 100)) * 0.0016) * st.reliability / 50 * ((st.mechanicalDnf ?? 50) / 50) * laps / 60;
    const pCrash = (0.013 + d.mistakeRate * 0.0007) * st.crash / 30 * ((st.driverErrorRate ?? 50) / 50) * (1 + w * 1.5) * laps / 60;
    const reason = roll < pMech ? MECH[Math.floor(Math.random() * MECH.length)] : roll < pMech + pCrash ? DRIVER_ERR[Math.floor(Math.random() * DRIVER_ERR.length)] : undefined;
    const retireLap = reason ? (roll >= pMech && Math.random() < 0.35 ? 1 : 1 + Math.floor(Math.random() * laps)) : Infinity;
    const compound: Compound = sprint ? "medium" : Math.random() < 0.3 ? "soft" : Math.random() < 0.25 ? "hard" : "medium";
    const twoStops = !sprint && (c.degradation >= 65 || compound === "soft");
    const stopCount = sprint ? 0 : twoStops ? 2 : 1;
    const firstStop = Math.round(laps * (twoStops ? 0.29 : 0.44) + jitter(2.5));
    const stops = stopCount === 2 ? [clamp(firstStop, 3, laps - 3), clamp(Math.round(laps * 0.65 + jitter(2)), firstStop + 3, laps - 2)] : stopCount === 1 ? [clamp(firstStop, 3, laps - 2)] : [];
    return { id: f.driverId, grid: gi + 1, dnfLap: 0, runPos: 0, startTyre: compound, d, t, elapsed: gi * 0.27 + jitter(0.5) * randomScale - (d.starts - 80) * 0.01, age: 0, compound, stops, pits: 0, retired: false, retireLap, reason, done: 0, led: 0, bestLap: Infinity,
      pace: paceLoss(s, f.driverId, f.teamId, round, c, st, "race") + (form.teams[f.teamId] ?? 0) + (form.setup[f.teamId] ?? 0) * 0.35 + (form.drivers[f.driverId] ?? 0) + jitter(0.45) * randomScale };
  });
  let order = [...cars];
  const snapshot = (lap: number, neutral: "sc" | "vsc" | null, pits: Map<string, { pit: boolean }>) => frames.push({
    lap, neutral,
    cars: [...order.map((car) => ({ id: car.id, elapsed: car.elapsed, compound: car.compound, age: car.age, pit: pits.get(car.id)?.pit ?? false, out: false })),
      ...outOrder.map((car) => ({ id: car.id, elapsed: car.elapsed, compound: car.compound, age: car.age, pit: false, out: true }))],
  });
  snapshot(0, null, new Map());
  for (let lap = 1; lap <= laps; lap++) {
    const sc = !!safetyCars && lap >= scLap && lap < scLap + 3;
    const vsc = !!vscs && lap === vscLap;
    if (safetyCars && lap === scLap) events.push({ type: "sc", lap, until: Math.min(laps, scLap + 3) });
    if (vsc) events.push({ type: "vsc", lap });
    const previous = [...order];
    const previousElapsed = new Map(previous.map((car) => [car.id, car.elapsed]));
    const times = new Map<string, { free: number; tyre: number; pit: boolean }>();
    previous.forEach((car, i) => {
      if (car.retireLap === lap) {
        car.retired = true; car.dnfLap = lap; car.runPos = i + 1; outOrder.push(car); incidents.push(`${car.id}:${car.reason}:${lap}`);
        events.push({ type: "retire", lap, id: car.id, reason: car.reason ?? "Retired", driverError: !!car.reason && DRIVER_ERR.includes(car.reason) });
        return;
      }
      const ahead = previous[i - 1];
      const gap = ahead ? (previousElapsed.get(car.id) ?? 0) - (previousElapsed.get(ahead.id) ?? 0) : Infinity;
      const oldTyre = tyreLoss(car.compound, car.age, c.degradation);
      const pit = car.stops.includes(lap);
      const inLap = car.stops.includes(lap + 1);
      let stationary = 0, pitLoss = 0;
      if (pit) {
        const pitRisk = (st.pitStopVariance ?? 40) / 50;
        const roll = Math.random();
        stationary = roll < 0.003 * pitRisk ? 8.5 + Math.random() * 6.5
                   : roll < 0.04 * pitRisk ? 4.2 + Math.random() * 3.3
                   : 2.0 + Math.random() * 0.7;
        pitLoss = 18 + c.overtaking * 0.06 + (stationary - 2.5);
        car.compound = car.compound === "hard" ? "medium" : "hard";
        car.age = 0; car.pits++; lastPit.set(car.id, lap);
        events.push({ type: "pit", lap, id: car.id, compound: car.compound, stationary: +stationary.toFixed(1) });
      }
      const tyre = tyreLoss(car.compound, car.age, c.degradation);
      const free = Math.max(c.baseLap, c.baseLap + 2.4 + car.pace + tyre - 0.03 * lap + w * c.baseLap * 0.09 + jitter(0.1) * randomScale * (1.2 - car.d.consistency / 250));
      let duration = free + (lap === 1 ? 4 + i * 0.12 : 0) + (pit ? 3 : inLap ? 2 : 0);
      if (ahead && !ahead.retired && gap < 1 && !sc && !vsc) duration += dirtyAirLoss(gap, c.overtaking, st);
      if (sc) duration = c.baseLap * 1.4;
      else if (vsc) duration = c.baseLap * 1.25;
      duration += pitLoss * (sc ? 0.6 : vsc ? 0.7 : 1);
      car.elapsed += duration;
      car.done++; car.age++;
      if (!pit && !inLap && lap > 1 && !sc && !vsc) {
        car.bestLap = Math.min(car.bestLap, free);
        if (free < globalBest) { globalBest = free; events.push({ type: "fastest", lap, id: car.id, time: free }); }
      }
      samples.push({ driverId: car.id, lap, time: duration, compound: car.compound, age: car.age - 1, pit, stationary, pitLoss, neutralized: sc || vsc });
      times.set(car.id, { free, tyre: pit ? oldTyre : tyre, pit });
    });
    order = previous.filter((car) => !car.retired);
    // Traffic is resolved against elapsed times. No pass without a genuine advantage;
    // pit cycles change order naturally, and no car can jump through another car.
    for (let i = 1; i < order.length; i++) {
      const car = order[i];
      let j = i;
      while (j > 0) {
        const ahead = order[j - 1];
        if (car.elapsed >= ahead.elapsed) break;
        const a = times.get(ahead.id), b = times.get(car.id);
        if (!a || !b) break;
        const pitCycle = a.pit || b.pit;
        const priorGap = (previousElapsed.get(car.id) ?? 0) - (previousElapsed.get(ahead.id) ?? 0);
        const advantage = a.free - b.free;
        const allowed = !sc && !vsc && advantage > passAdvantage(c.overtaking, s.year >= 2011 && w === 0 && lap > 2 && priorGap < 1, a.tyre - b.tyre, st);
        if (!pitCycle && !allowed) { car.elapsed = ahead.elapsed + 0.2; break; }
        if (!pitCycle) { overtakes++; events.push({ type: "pass", lap, id: car.id, other: ahead.id, pos: j }); }
        else {
          const since = lap - (lastPit.get(car.id) ?? -99);
          events.push({ type: "pitpass", lap, id: car.id, other: ahead.id, pos: j, kind: a.pit && !b.pit ? (since > 0 && since <= 8 ? "undercut" : lastPit.has(car.id) ? "overcut" : "pit") : "pit" });
        }
        order[j] = ahead; order[j - 1] = car; j--;
      }
    }
    // A blocked pass can push a car's clock back past a car it had already passed; keep the running order consistent with the clocks.
    for (let i = 1; i < order.length; i++) if (order[i].elapsed < order[i - 1].elapsed) order[i].elapsed = order[i - 1].elapsed + 0.05;
    if (order[0]) order[0].led++;
    snapshot(lap, sc ? "sc" : vsc ? "vsc" : null, times);
  }
  const winner = order[0];
  const fastest = [...cars].filter((car) => Number.isFinite(car.bestLap)).sort((a, b) => a.bestLap - b.bestLap)[0];
  const flTime = (car: { id: string; bestLap: number }) => (!sprint && fastest?.id === car.id && Number.isFinite(car.bestLap) ? { fastestLapTime: lapStr(car.bestLap) } : {});
  const results: Result[] = order.map((car, i) => {
    const gap = Math.max(0, car.elapsed - (winner?.elapsed ?? car.elapsed));
    const lapped = Math.min(laps - 1, Math.floor(gap / ((winner?.elapsed ?? c.baseLap * laps) / laps)));
    return { driverId: car.id, grid: car.grid, laps: laps - lapped, status: "FIN", fastestLap: !sprint && fastest?.id === car.id, pointsOverride: null, lapsLed: car.led, pits: car.pits, startTyre: car.startTyre, ...flTime(car),
      time: i === 0 ? timeStr(car.elapsed) : lapped ? `+${lapped} Lap${lapped === 1 ? "" : "s"}` : `+${gap.toFixed(3)}s` };
  });
  cars.filter((car) => car.retired).sort((a, b) => b.done - a.done || a.elapsed - b.elapsed).forEach((car) => results.push({ driverId: car.id, grid: car.grid, laps: car.done, status: "DNF", reason: car.reason, time: car.reason ?? "DNF", fastestLap: !sprint && fastest?.id === car.id, pointsOverride: null, lapsLed: car.led, pits: car.pits, startTyre: car.startTyre, dnfLap: car.dnfLap, runPos: car.runPos, ...flTime(car) }));
  return { results, safetyCars, incidents, diagnostics: { overtakes, vscs, laps: samples }, replay: { laps, baseLap: c.baseLap, sprint, frames, events } };
}

/** Simulate a full weekend into the season (mutates). */
export function simulateWeekend(s: Season, race: Race, c: Conditions, st: SimSettings, parts: { quali?: boolean; race?: boolean } = { quali: true, race: true }) {
  const round = s.races.indexOf(race) + 1;
  if (race.status === "cancelled") return null;
  let q: QualiSim | null = null, r: RaceSim | null = null, sp: RaceSim | null = null;
  if (parts.quali) { q = simulateQualifying(s, race, round, c, st); race.quali = q.rows; }
  if (parts.race) {
    if (race.sprint) { sp = simulateRace(s, race, round, c, st, true); race.sprintResults = sp.results; }
    r = simulateRace(s, race, round, c, st);
    race.results = r.results;
    race.status = "completed";
  }
  syncGrid(race);
  return { q, r, sp };
}

// ------------------------------------------------------------------ R&D presets, driver priority and the development hierarchy

/** One-click development packages for the Upgrades tab. Values are rating points (one point ≈ 0.09s of lap time). */
export const RD_PRESETS: { id: string; label: string; qualiPace: number; racePace: number }[] = [
  { id: "custom", label: "Custom part", qualiPace: 1, racePace: 1 },
  { id: "floor", label: "Major Floor & Venturi Tunnels", qualiPace: 1.2, racePace: 1.3 },
  { id: "lowdrag", label: "Low-Drag Monza Aero Spec", qualiPace: 0.8, racePace: 0.9 },
  { id: "highdf", label: "High-Downforce Wing Spec", qualiPace: 1.1, racePace: 1.1 },
  { id: "engine", label: "Engine Spec B & Cooling", qualiPace: 0.6, racePace: 0.8 },
  { id: "weight", label: "Chassis Weight Stripping", qualiPace: 0.5, racePace: 0.5 },
];

/** Rounds a "Driver 1 priority" part is exclusive before the whole team gets it. */
export const UPGRADE_PRIORITY_ROUNDS = 2;

export interface UpgradeForm { teamId: string; round: number; name: string; qualiPace: number; racePace: number; priority: "team" | "driver1" }

/**
 * Turns the Upgrades form into stored parts. A team-wide part is one entry. "Driver 1 priority" is two: an exclusive
 * copy for the team's first driver that lasts `UPGRADE_PRIORITY_ROUNDS` rounds, then the team-wide copy.
 */
export function buildUpgrades(s: Season, f: UpgradeForm, newId: () => string): Upgrade[] {
  const base = { teamId: f.teamId, qualiPace: f.qualiPace, racePace: f.racePace };
  const first = lineup(s, f.round).find((x) => x.teamId === f.teamId)?.driverId;
  if (f.priority !== "driver1" || !first) return [{ id: newId(), round: f.round, name: f.name, ...base }];
  return [
    { id: newId(), round: f.round, name: `${f.name} (driver priority)`, ...base, driverId: first, until: f.round + UPGRADE_PRIORITY_ROUNDS },
    { id: newId(), round: f.round + UPGRADE_PRIORITY_ROUNDS, name: f.name, ...base },
  ];
}

export interface HierarchyRow { teamId: string; baseline: number; upgrades: number; current: number; gain: number; rank: number; baselineRank: number }

/**
 * In-season pace progression per team. Baseline is the car at round 1 without any upgrades; current is the car going
 * into `round` (upgrades, development and live form included). Rows are ordered by current pace.
 */
export function developmentHierarchy(s: Season, round: number): HierarchyRow[] {
  const bare: Season = { ...s, upgrades: [], autoDevelopment: false };
  const rows = seasonTeamIds(s).map((teamId) => {
    const baseline = teamAt(bare, teamId, 1).racePace, current = teamAt(s, teamId, round).racePace;
    return { teamId, baseline, current, gain: current - baseline, upgrades: (s.upgrades ?? []).filter((u) => u.teamId === teamId && !u.driverId).length, rank: 0, baselineRank: 0 };
  });
  [...rows].sort((a, b) => b.baseline - a.baseline).forEach((r, i) => (r.baselineRank = i + 1));
  rows.sort((a, b) => b.current - a.current).forEach((r, i) => (r.rank = i + 1));
  return rows;
}
