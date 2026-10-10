import type { DriverRatings, QualiRow, Race, Result, Season, TeamRatings } from "./types";
import { lineup, syncGrid } from "./compute";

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

/** Team ratings at a round including manual upgrades and automatic development. */
export function teamAt(s: Season, id: string, round: number): TeamRatings {
  const r = { ...teamR(s, id) };
  (s.upgrades ?? []).filter((u) => u.teamId === id && u.round <= round).forEach((u) => { r.qualiPace += u.qualiPace; r.racePace += u.racePace; });
  if (s.autoDevelopment) {
    const g = ((r.devRate - 50) / 50) * (r.upgradePotential / 100) * 0.15 * (round - 1);
    r.qualiPace += g; r.racePace += g;
  }
  return r;
}

export interface Conditions { weather: "dry" | "wet" | "mixed"; speed: "high" | "medium" | "low"; overtaking: number; degradation: number; evolution: number; baseLap: number; laps: number }
export interface SimSettings { randomness: number; driverInfluence: number; teamInfluence: number; reliability: number; weather: number; safetyCar: number; crash: number }
export const DEFAULT_SETTINGS: SimSettings = { randomness: 50, driverInfluence: 50, teamInfluence: 70, reliability: 50, weather: 50, safetyCar: 40, crash: 30 };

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

export function defaultConditions(race: Race): Conditions {
  const m = TRACKS.find(([re]) => re.test(race.circuit) || re.test(race.name))?.[1] ?? {};
  const baseLap = m.baseLap ?? 88;
  return { weather: "dry", speed: "medium", overtaking: 50, degradation: 50, evolution: 50, laps: Math.round(5450 / baseLap), ...m, baseLap };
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

function paceScore(s: Season, driverId: string, teamId: string, round: number, c: Conditions, st: SimSettings, kind: "quali" | "race") {
  const t = teamAt(s, teamId, round);
  const d = driverR(s, driverId);
  const form = s.ratings?.form[driverId] ?? 0;
  const speedMix = c.speed === "high" ? [0.6, 0.4] : c.speed === "low" ? [0.25, 0.75] : [0.45, 0.55];
  const car = (kind === "quali" ? t.qualiPace : t.racePace) * 0.6 + (t.straight * speedMix[0] + t.cornering * speedMix[1]) * 0.4;
  let drv = kind === "quali" ? d.qualiPace : d.racePace * 0.7 + d.tires * 0.15 + d.consistency * 0.15;
  const w = wetness(c) * (st.weather / 50);
  drv += w * (d.wet - 80) * 0.5;
  const carW = car + w * (t.wet - 80) * 0.3 + (kind === "race" ? (t.tires - 80) * (c.degradation / 100) * 0.3 : 0);
  const ti = st.teamInfluence / 100, di = st.driverInfluence / 100;
  const base = (carW * ti + drv * di) / Math.max(0.01, ti + di);
  const noise = gauss() * 1.6 * (st.randomness / 50) * (1.2 - d.consistency / 200) * (1 + w * 0.6) * (kind === "race" ? 1.8 : 1);
  return base + form * 0.4 + noise;
}

export interface QualiSim { rows: QualiRow[]; times: Record<string, number[]> }

export function simulateQualifying(s: Season, race: Race, round: number, c: Conditions, st: SimSettings): QualiSim {
  const field = lineup(s, round);
  const n = field.length;
  const q2n = n > 10 ? Math.min(n, Math.round(n * 0.75)) : n;
  const q3n = Math.min(10, n);
  const times: Record<string, number[]> = {};
  const lap = (id: string, team: string, session: number) => {
    const sc = paceScore(s, id, team, round, c, st, "quali");
    const evo = 1 - (c.evolution / 100) * 0.004 * session;
    return c.baseLap * (1 + (100 - sc) * 0.0011) * evo * (1 + wetness(c) * 0.1);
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
  return { rows, times };
}

const MECH = ["Engine", "Gearbox", "Hydraulics", "Electrical", "Power unit", "Brakes", "Suspension", "Puncture"];
const DRIVER_ERR = ["Crash", "Collision", "Spin"];

export interface RaceSim { results: Result[]; safetyCars: number; incidents: string[] }

export function simulateRace(s: Season, race: Race, round: number, c: Conditions, st: SimSettings, sprint = false): RaceSim {
  const field = lineup(s, round);
  const gridOrder = race.quali.length ? race.quali.map((q) => q.driverId).filter((id) => field.some((f) => f.driverId === id)) : [];
  field.forEach((f) => { if (!gridOrder.includes(f.driverId)) gridOrder.push(f.driverId); });
  const laps = sprint ? Math.round(c.laps / 3) : c.laps;
  const len = laps / 60;
  const w = wetness(c);
  const scProb = Math.min(0.95, (st.safetyCar / 100) * (0.5 + w * 0.6) * (sprint ? 0.5 : 1));
  const safetyCars = Math.random() < scProb ? 1 + (Math.random() < scProb * 0.4 ? 1 : 0) : 0;
  const incidents: string[] = [];
  const rows = gridOrder.map((id, gi) => {
    const teamId = field.find((f) => f.driverId === id)!.teamId;
    const t = teamAt(s, teamId, round);
    const d = driverR(s, id);
    const grid = gi + 1;
    let perf = paceScore(s, id, teamId, round, c, st, "race");
    const gridWeight = 0.15 + (c.overtaking / 100) * 0.35;
    perf -= (grid - 1) * gridWeight * (1 - (d.overtaking - 70) / 120);
    perf += (d.starts - 80) * 0.04 + (d.defending - 80) * 0.02 * (c.overtaking / 100);
    // reliability / incidents (per race probabilities kept low)
    const pMech = ((100 - t.reliability) / 100) * 0.35 * (st.reliability / 50) * len;
    const pErr = (d.mistakeRate / 100) * 0.12 * (st.crash / 50) * (1 + w * 1.5) * len * (1.2 - d.experience / 250);
    let status: Result["status"] = "FIN", reason: string | undefined, lapsDone = laps;
    const roll = Math.random();
    if (roll < pMech) { status = "DNF"; reason = MECH[Math.floor(Math.random() * MECH.length)]; }
    else if (roll < pMech + pErr) { status = "DNF"; reason = DRIVER_ERR[Math.floor(Math.random() * DRIVER_ERR.length)]; }
    if (status === "DNF") { lapsDone = Math.floor(Math.random() * laps * 0.95); incidents.push(`${id}:${reason}:${lapsDone}`); }
    const pits = sprint ? 0 : Math.max(1, Math.round(1 + c.degradation / 55 + w * 0.8 + gauss() * 0.4 - (d.tires - 80) / 40));
    return { id, grid, perf, status, reason, lapsDone, pits };
  });
  const fin = rows.filter((r) => r.status === "FIN").sort((a, b) => b.perf - a.perf);
  const dnf = rows.filter((r) => r.status !== "FIN").sort((a, b) => b.lapsDone - a.lapsDone);
  const top = fin[0]?.perf ?? 0;
  const winnerTime = laps * c.baseLap * (1.04 + w * 0.08) + (safetyCars * 4 * c.baseLap * 0.4);
  const compress = safetyCars ? 0.55 : 1;
  const flCandidates = fin.slice(0, Math.max(1, Math.min(10, fin.length)));
  const fl = flCandidates.length ? flCandidates.map((r) => ({ id: r.id, v: r.perf + gauss() * 2 })).sort((a, b) => b.v - a.v)[0].id : null;
  const results: Result[] = [];
  let prevGap = 0;
  fin.forEach((r, i) => {
    const gap = i === 0 ? 0 : Math.max(prevGap + 0.2 + Math.random() * 0.8, (top - r.perf) * len * 3 * compress + i * 0.6);
    prevGap = gap;
    const lapped = Math.floor(gap / (c.baseLap * 1.04));
    results.push({
      driverId: r.id, grid: r.grid, laps: laps - lapped, status: "FIN", fastestLap: !sprint && r.id === fl, pointsOverride: null,
      lapsLed: 0, pits: r.pits, time: i === 0 ? timeStr(winnerTime) : lapped ? `+${lapped} Lap${lapped > 1 ? "s" : ""}` : `+${gap.toFixed(3)}s`,
    });
  });
  if (results[0]) results[0].lapsLed = Math.round(laps * (0.55 + Math.random() * 0.45));
  if (results[1] && results[0]) results[1].lapsLed = laps - results[0].lapsLed;
  dnf.forEach((r) => results.push({ driverId: r.id, grid: r.grid, laps: r.lapsDone, status: "DNF", reason: r.reason, time: r.reason ?? "DNF", fastestLap: false, pointsOverride: null, lapsLed: 0, pits: r.pits }));
  return { results, safetyCars, incidents };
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
