import { computeSeason, lineup, seasonTeamIds } from "./compute";
import { careerSeasonCopy, carryPlayerForward } from "./driverMode";
import { uid } from "./format";
import { LIBRARY, libraryItems } from "./library";
import { defaultDriver, driverR, ensureRatings, teamR } from "./sim";
import type { Driver, DriverRatings, Race, Season, Team, TeamRatings } from "./types";

/**
 * Multi-season progression. Advancing a season either
 *  - pulls the authentic next year (calendar, car rankings, real grid) from the library, or
 *  - runs an AI "silly season" (retirements, promotions, sackings, rookies, car development, calendar rotation)
 * while keeping the player in their signed seat with all of their career stats.
 * Everything is pure: the source season is never mutated, and `rng` can be seeded for reproducible results.
 */

export type Rng = () => number;
export interface AdvanceInput {
  /** The finished (or in-progress) season to advance from. */
  season: Season;
  /** Chosen team for the player (career seasons). Ignored when the season has no driver career. */
  teamId?: string;
  drivers: Record<string, Driver>;
  teams: Record<string, Team>;
  /** Every season in the archive; used to estimate driver ages from their debut year. */
  allSeasons?: Season[];
  rng?: Rng;
}
export interface AdvanceResult {
  season: Season;
  /** Driver and team records the store does not know yet. */
  newDrivers: Driver[];
  newTeams: Team[];
  report: string[];
  mode: "historical" | "market";
}

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const gaussOf = (rng: Rng) => { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const stripSuffix = (name: string) => name.replace(/ · S\d+$/, "");

/** Overall driver rating used for market decisions. */
export const overall = (d: DriverRatings) => (d.qualiPace + d.racePace * 2 + d.consistency) / 4;

// ------------------------------------------------------------------ ages

let LIB_DEBUT: Map<string, number> | null = null;
/** First library season each real driver appears in, by normalized name. */
function libraryDebuts() {
  if (LIB_DEBUT) return LIB_DEBUT;
  const m = new Map<string, number>();
  for (const t of LIBRARY) {
    if (t.series) continue;
    [...t.teams.flatMap((x) => x[8]), ...(t.extraDrivers ?? [])].forEach(([name]) => m.set(norm(name), Math.min(m.get(norm(name)) ?? Infinity, t.year)));
  }
  return (LIB_DEBUT = m);
}

/** Age in a given year: from the date of birth when known, otherwise estimated as 21 at debut. */
export function estimateAge(driver: Driver | undefined, driverId: string, year: number, debuts: Map<string, number>) {
  const born = parseInt(driver?.dob?.slice(0, 4) ?? "", 10);
  if (born > 1900) return year - born;
  const debut = Math.min(debuts.get(driverId) ?? Infinity, driver ? libraryDebuts().get(norm(driver.name)) ?? Infinity : Infinity);
  return 21 + Math.max(0, year - (Number.isFinite(debut) ? debut : year));
}

function debutYears(seasons: Season[]) {
  const m = new Map<string, number>();
  seasons.forEach((s) => s.entries.forEach((e) => m.set(e.driverId, Math.min(m.get(e.driverId) ?? Infinity, s.year))));
  return m;
}

// ------------------------------------------------------------------ calendar rotation

const HERITAGE = /monaco|monza|silverstone|spa|francorchamps|suzuka|interlagos|carlos pace|albert park|yas marina|zandvoort/i;

/** Venues from recent library seasons that could replace a rested race. */
function reserveVenues(onCalendar: Race[]) {
  const have = new Set(onCalendar.flatMap((r) => [norm(r.circuit), norm(r.name)]));
  const out = new Map<string, Omit<Race, "id" | "status" | "results" | "sprintResults" | "quali" | "notes" | "sprint">>();
  for (const t of LIBRARY) {
    if (t.series || t.year < 2008) continue;
    t.races.forEach(([name, circuit, country, , , cancelled]) => {
      if (cancelled || have.has(norm(circuit)) || have.has(norm(name))) return;
      out.set(norm(circuit), { name, circuit, country, date: "" });
    });
  }
  return [...out.values()];
}

/** The nearest Sunday of the following year: calendars keep their weekend slots from year to year. */
export function nextYearSunday(date: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1] + 1, +m[2] - 1, +m[3]));
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (dow <= 3 ? -dow : 7 - dow));
  return d.toISOString().slice(0, 10);
}

/**
 * Rotate a calendar for the next season: the opener and finale keep their slots, the rest drift a few places
 * (keeping regions roughly together), heritage races stay, and up to two other venues rest in favour of fresh ones.
 */
export function rotateCalendar(races: Race[], rng: Rng = Math.random): { races: Race[]; notes: string[] } {
  const live = races.filter((r) => r.status !== "cancelled");
  const notes: string[] = [];
  if (live.length < 4) return { races: live.map((r) => ({ ...structuredClone(r), id: uid(), status: "scheduled", results: [], sprintResults: [], quali: [], notes: "", summary: undefined, date: nextYearSunday(r.date) })), notes };
  const n = live.length;
  const dates = live.map((r) => r.date).sort();
  const slotSprint = live.map((r) => r.sprint);

  const keyed = live.map((r, i) => ({ r, k: i === 0 ? -Infinity : i === n - 1 ? Infinity : i + gaussOf(rng) * 1.4 }));
  const order = keyed.sort((a, b) => (a.k === b.k ? 0 : a.k < b.k ? -1 : 1)).map((x) => ({ ...x.r }));

  const swaps = n >= 12 ? Math.min(2, Math.round(rng() * 2.4)) : 0;
  if (swaps) {
    const reserve = reserveVenues(live);
    for (let s = 0; s < swaps && reserve.length; s++) {
      const rest = order.map((r, i) => ({ r, i })).filter(({ r, i }) => i > 0 && i < n - 1 && !HERITAGE.test(`${r.circuit} ${r.name}`));
      if (!rest.length) break;
      const out = rest[Math.floor(rng() * rest.length)];
      const inn = reserve.splice(Math.floor(rng() * reserve.length), 1)[0];
      notes.push(`${inn.name} Grand Prix joins the calendar, replacing ${out.r.name}`);
      order[out.i] = { ...out.r, ...inn, date: out.r.date };
    }
  }
  const next: Race[] = order.map((r, i) => ({
    id: uid(), name: r.name, circuit: r.circuit, country: r.country, date: nextYearSunday(dates[i] ?? r.date),
    sprint: !!slotSprint[i], status: "scheduled", results: [], sprintResults: [], quali: [], notes: "",
  }));
  const moved = next.filter((r, i) => live[i].name !== r.name).length;
  if (moved) notes.unshift(`Calendar reshuffled: ${moved} of ${n} rounds changed place`);
  return { races: next, notes };
}

// ------------------------------------------------------------------ rookies

const NAMES: Record<string, [string[], string[]]> = {
  GB: [["Oliver", "Harry", "Jack", "Theo", "Freddie", "Arthur"], ["Ashby", "Rowntree", "Calloway", "Whitlock", "Penhale", "Strickland"]],
  FR: [["Louis", "Hugo", "Jules", "Mathis", "Enzo", "Gabin"], ["Marchand", "Delacroix", "Lemoine", "Fabre", "Rochefort", "Vauquelin"]],
  IT: [["Matteo", "Luca", "Dario", "Giulio", "Nicolo", "Tommaso"], ["Bellini", "Ferrante", "Moretti", "Valenti", "Sartori", "Cattaneo"]],
  DE: [["Lukas", "Felix", "Jonas", "Moritz", "Leon", "Paul"], ["Brandt", "Hofmann", "Kessler", "Lindner", "Vogelsang", "Reitmeier"]],
  ES: [["Pablo", "Alvaro", "Hector", "Mateo", "Iker", "Dani"], ["Navarro", "Cordero", "Quintana", "Salvatierra", "Montero", "Elizondo"]],
  NL: [["Daan", "Sven", "Thijs", "Bram", "Joris", "Lars"], ["van der Berg", "de Wit", "Hoekstra", "Brouwer", "Kuipers", "Ten Brink"]],
  BR: [["Caio", "Rafael", "Thiago", "Enzo", "Davi", "Bruno"], ["Albuquerque", "Siqueira", "Tavares", "Brandao", "Nogueira", "Ferraz"]],
  AU: [["Jack", "Lachlan", "Mitch", "Bailey", "Cooper", "Hayden"], ["Tolliver", "Harcourt", "McAllister", "Prowse", "Dunstan", "Kerrigan"]],
  JP: [["Kenji", "Ryo", "Haruto", "Sota", "Yuma", "Takumi"], ["Matsuoka", "Ishikawa", "Hasegawa", "Nakagawa", "Okabe", "Sugiyama"]],
  US: [["Colton", "Mason", "Tyler", "Brady", "Cade", "Wyatt"], ["Hargrove", "Whitaker", "Dunmore", "Castellan", "Rourke", "Ellsworth"]],
  SE: [["Axel", "Elias", "Viktor", "Melker", "Noel", "Hugo"], ["Lindqvist", "Sjöberg", "Dahlgren", "Holmberg", "Ekström", "Wallin"]],
  DK: [["Magnus", "Emil", "Frederik", "Oskar", "Kasper", "Mikkel"], ["Rasmussen", "Holgersen", "Bruun", "Lykke", "Skovgaard", "Winther"]],
  FI: [["Aleksi", "Eetu", "Onni", "Veeti", "Santeri", "Jere"], ["Heikkila", "Koskinen", "Laine", "Salminen", "Virtanen", "Rautio"]],
  MX: [["Santiago", "Diego", "Emiliano", "Ricardo", "Mateo", "Arturo"], ["Villaseñor", "Quiroga", "Barragan", "Escobedo", "Zamudio", "Ibarra"]],
  AR: [["Facundo", "Tomas", "Bautista", "Ignacio", "Lautaro", "Joaquin"], ["Cabrera", "Ledesma", "Maidana", "Peralta", "Sandoval", "Quiroz"]],
  CA: [["Liam", "Noah", "Ethan", "Owen", "Gabriel", "Mathieu"], ["Beaulieu", "Fortin", "Gagnon", "Thorburn", "Lacasse", "Rousseau"]],
  CN: [["Wei", "Hao", "Jun", "Zihan", "Yichen", "Bo"], ["Zhao", "Liang", "Fang", "Qiu", "Tao", "Xue"]],
  NZ: [["Finn", "Hunter", "Mason", "Caleb", "Rhys", "Lachie"], ["Tuwhare", "Ormond", "Gillespie", "Hapuku", "Strachan", "Brinsley"]],
  AT: [["Jakob", "Maximilian", "Tobias", "Florian", "Matthias", "Lorenz"], ["Pichler", "Gruber", "Steinmetz", "Hochleitner", "Brunner", "Aigner"]],
  TH: [["Nattapong", "Kittipat", "Pasit", "Thanawat", "Arun", "Chaiwat"], ["Srisai", "Wongsakul", "Chantarat", "Rattanakorn", "Phuangphet", "Saetang"]],
};
const NATS = Object.keys(NAMES);

interface Rookie { driver: Driver; ratings: DriverRatings; tier: string }

function makeRookies(count: number, year: number, taken: Set<string>, usedNumbers: Set<number>, rng: Rng): Rookie[] {
  const out: Rookie[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  let guard = 0;
  while (out.length < count && guard++ < 200) {
    const nat = pick(NATS), [firsts, lasts] = NAMES[nat];
    const name = `${pick(firsts)} ${pick(lasts)}`;
    if (taken.has(norm(name))) continue;
    taken.add(norm(name));
    let number = 2 + Math.floor(rng() * 97);
    while (usedNumbers.has(number)) number = 2 + Math.floor(rng() * 97);
    usedNumbers.add(number);
    const age = 18 + Math.floor(rng() * 4);
    const base = 66 + rng() * 16;
    const b = Math.round(base);
    const ratings: DriverRatings = {
      ...defaultDriver(b), qualiPace: clamp(b + Math.round((rng() - 0.4) * 5)), racePace: b, consistency: b - 6, overtaking: b - 1, defending: b - 3, tires: b - 4,
      wet: clamp(b + Math.round((rng() - 0.5) * 8)), starts: b - 1, experience: 12, mistakeRate: 42,
    };
    const last = name.split(" ").pop() ?? name;
    out.push({ ratings, tier: "", driver: { id: slug(name), name, code: norm(last).slice(0, 3).toUpperCase(), nationality: nat, number, dob: `${year - age}-06-15`, bio: "" } });
  }
  out.sort((a, b) => overall(b.ratings) - overall(a.ratings));
  out.forEach((r, i) => { r.tier = i === 0 ? "F2 champion" : i === 1 ? "F2 runner-up" : overall(r.ratings) >= 72 ? "F2 graduate" : "F3 graduate"; r.driver.bio = `${r.tier}, graduated to Formula 1 in ${year}.`; });
  return out;
}

// ------------------------------------------------------------------ rating evolution

/** Young drivers improve, veterans slowly decline; small random swings keep careers varied. */
export function evolveDriver(d: DriverRatings, age: number, rng: Rng): DriverRatings {
  const growth = age < 22 ? 2.6 : age < 25 ? 1.6 : age < 29 ? 0.4 : age < 33 ? -0.3 : age < 37 ? -1.2 : -2.2;
  const wobble = () => (rng() - 0.5) * 2;
  const next = { ...d };
  next.qualiPace = clamp(d.qualiPace + growth - (age > 30 ? 0.4 : 0) + wobble());
  next.racePace = clamp(d.racePace + growth + wobble());
  next.consistency = clamp(d.consistency + growth * 0.6 + wobble() * 0.6);
  next.overtaking = clamp(d.overtaking + growth * 0.4 + wobble() * 0.6);
  next.tires = clamp(d.tires + growth * 0.4 + wobble() * 0.5);
  next.starts = clamp(d.starts + growth * 0.3 + wobble() * 0.5);
  next.wet = clamp(d.wet + growth * 0.2 + wobble() * 0.6);
  next.experience = clamp(d.experience + 5);
  next.mistakeRate = clamp(d.mistakeRate + (age < 25 ? -2.5 : age > 36 ? 1 : -0.5));
  return next;
}

/** Cars regress toward the grid average, then swing with development rate and luck. */
export function developTeam(r: TeamRatings, mean: number, rng: Rng): TeamRatings {
  const shift = (mean - r.racePace) * 0.28 + gaussOf(rng) * 3 + (r.devRate - 75) / 12;
  const clampedShift = clamp(r.racePace + shift, 55, 99) - r.racePace;
  const add = (v: number, k = 1) => clamp(v + clampedShift * k, 0, 100);
  return { ...r, qualiPace: add(r.qualiPace), racePace: add(r.racePace), straight: add(r.straight), cornering: add(r.cornering), tires: add(r.tires, 0.6), wet: add(r.wet, 0.5), reliability: clamp(r.reliability + clampedShift * 0.3 + (rng() - 0.5) * 3, 40, 98) };
}

// ------------------------------------------------------------------ the silly season

interface MarketOutcome { entries: Season["entries"]; report: string[]; newDrivers: Driver[]; ratings: NonNullable<Season["ratings"]> }

function runMarket(src: Season, input: AdvanceInput, rng: Rng, pid: string | undefined, playerTeam: string | undefined): MarketOutcome {
  const { drivers } = input;
  const next = src.year + 1;
  const debuts = debutYears(input.allSeasons ?? [src]);
  const st = computeSeason(src);
  const ratings = structuredClone(ensureRatings(structuredClone(src)));
  const report: string[] = [];
  const nameOf = (id: string) => drivers[id]?.name ?? id;
  const teamName = (id: string) => input.teams[id]?.constructor ?? id;

  // Current grid at the final round, and how many seats each team has to fill.
  const teamIds = seasonTeamIds(src);
  const grid = new Map<string, string[]>(teamIds.map((id) => [id, []]));
  lineup(src, Math.max(1, src.races.length)).forEach((f) => (grid.get(f.teamId) ?? grid.set(f.teamId, []).get(f.teamId)!).push(f.driverId));
  const capacity = new Map([...grid].map(([id, ds]) => [id, Math.max(2, ds.length)]));

  // Team strength: constructors' order if the season ran, otherwise car ratings.
  const byRating = [...grid.keys()].sort((a, b) => teamR(src, b).racePace - teamR(src, a).racePace);
  const strengthOrder = st.completed > 0 ? st.teamStandings.map((t) => t.id).filter((id) => grid.has(id)) : byRating;
  [...grid.keys()].forEach((id) => { if (!strengthOrder.includes(id)) strengthOrder.push(id); });
  const rank = (id: string) => strengthOrder.indexOf(id);

  // Driver performance relative to the machinery.
  const dRank = new Map(st.driverStandings.map((d, i) => [d.id, i]));
  const pts = new Map(st.driverStandings.map((d) => [d.id, d.points]));
  const maxPts = Math.max(0, ...st.driverStandings.map((d) => d.points));
  const ran = st.completed >= 3 && maxPts > 0;
  const seat = (id: string) => [...grid].find(([, ds]) => ds.includes(id))?.[0];
  const overperf = (id: string, team: string | undefined) => (ran && team != null && dRank.has(id) ? clamp(rank(team) * 2 + 0.5 - (dRank.get(id) ?? 0), -8, 8) : 0);
  const absPerf = (id: string) => (ran ? (100 * (pts.get(id) ?? 0)) / maxPts : 50);
  const ageOf = (id: string) => estimateAge(drivers[id], id, next, debuts);
  const noise = new Map<string, number>();
  const luck = (id: string) => noise.get(id) ?? (noise.set(id, (rng() - 0.5) * 8), noise.get(id)!);
  const value = (id: string, team?: string) => {
    const age = ageOf(id);
    return overall(driverR(src, id)) * 0.5 + absPerf(id) * 0.15 + overperf(id, team) + Math.max(0, 26 - age) * 0.8 - Math.max(0, age - 34) * 1.5 + luck(id);
  };

  const vacant: string[] = [];
  const free: string[] = [];
  /** Where released drivers came from, so their results are judged against the car they actually drove. */
  const lastTeam = new Map<string, string>();
  const locked = new Set<string>(pid ? [pid] : []);

  // 1. The player's seat is pinned. Moving teams displaces the weakest driver there and opens their old seat.
  if (pid && playerTeam) {
    const old = seat(pid);
    if (old && old !== playerTeam) { grid.get(old)!.splice(grid.get(old)!.indexOf(pid), 1); vacant.push(old); }
    const dest = grid.get(playerTeam) ?? grid.set(playerTeam, []).get(playerTeam)!;
    if (!dest.includes(pid)) {
      if (dest.length >= (capacity.get(playerTeam) ?? 2)) {
        const out = [...dest].sort((a, b) => value(a, playerTeam) - value(b, playerTeam))[0];
        dest.splice(dest.indexOf(out), 1); free.push(out); lastTeam.set(out, playerTeam);
        report.push(`${nameOf(out)} makes way for ${nameOf(pid)} at ${teamName(playerTeam)}`);
      }
      dest.push(pid);
    }
  }

  // 2. Retirements: veterans past their mid-30s, more likely the older and slower they are.
  const everyone = [...grid.values()].flat().filter((id) => id !== pid);
  for (const id of everyone) {
    const age = ageOf(id), o = overall(driverR(src, id));
    const p = clamp((age - 35) * 0.08, 0, 0.8) + (age > 32 && o < 74 ? 0.1 : 0);
    if (rng() < p) {
      const t = seat(id)!; grid.get(t)!.splice(grid.get(t)!.indexOf(id), 1); vacant.push(t); locked.add(id);
      report.push(`${nameOf(id)} (${age}) retires from Formula 1`);
    }
  }

  // 3. Underperformers lose their seats: beaten by a teammate, behind their car, or simply too slow. At most four.
  const sackCandidates = [...grid.values()].flat().filter((id) => !locked.has(id)).map((id) => {
    const age = ageOf(id), team = seat(id)!;
    const mate = grid.get(team)!.find((x) => x !== id);
    const beaten = ran && mate != null && (pts.get(id) ?? 0) < (pts.get(mate) ?? 0) * 0.4 ? 1 : 0;
    const worse = ran ? Math.max(0, -overperf(id, team)) / 8 : 0;
    const o = overall(driverR(src, id));
    let p = 0.04 + worse * 0.18 + beaten * 0.18 + (o < 74 ? 0.12 : 0) - (o >= 88 ? 0.05 : 0);
    if (age < 24) p *= 0.6;
    return { id, p: clamp(p, 0, 0.5), team };
  }).sort((a, b) => b.p - a.p);
  let sacked = 0;
  for (const c of sackCandidates) {
    if (sacked >= 4) break;
    if (rng() < c.p) {
      grid.get(c.team)!.splice(grid.get(c.team)!.indexOf(c.id), 1); vacant.push(c.team); free.push(c.id); lastTeam.set(c.id, c.team); sacked++;
      report.push(`${teamName(c.team)} drop ${nameOf(c.id)}`);
    }
  }

  // 4. Rookies graduate from the feeder series to fill what the veterans leave behind.
  const taken = new Set(Object.values(drivers).map((d) => norm(d.name)));
  const usedNumbers = new Set([...Object.values(drivers).map((d) => d.number), ...src.entries.map((e) => e.number ?? 0)]);
  const rookies = makeRookies(vacant.length + 2, next, taken, usedNumbers, rng);
  const rookieById = new Map(rookies.map((r) => [r.driver.id, r]));
  rookies.forEach((r) => { ratings.drivers[r.driver.id] = r.ratings; });
  const pool = [...free, ...rookies.map((r) => r.driver.id)];
  const valueOf = (id: string) => (rookieById.has(id) ? overall(rookieById.get(id)!.ratings) * 0.5 + 8 + luck(id) : value(id, lastTeam.get(id)));

  // 5. The market: the best team's seat fills first; a driver poached from a weaker team opens a seat further down.
  const signed: { id: string; team: string; from: string | null }[] = [];
  let guard = 0;
  while (vacant.length && guard++ < 100) {
    vacant.sort((a, b) => rank(a) - rank(b));
    const team = vacant.shift()!;
    const cands = [
      ...pool.map((id) => ({ id, from: null as string | null, v: valueOf(id) })),
      ...[...grid].filter(([t]) => rank(t) > rank(team)).flatMap(([t, ds]) => ds.filter((id) => !locked.has(id)).map((id) => ({ id, from: t as string | null, v: value(id, t) - 1.5 }))),
    ].sort((a, b) => b.v - a.v);
    const best = cands[0];
    if (!best) break;
    if (best.from) { grid.get(best.from)!.splice(grid.get(best.from)!.indexOf(best.id), 1); vacant.push(best.from); }
    else pool.splice(pool.indexOf(best.id), 1);
    grid.get(team)!.push(best.id); locked.add(best.id);
    signed.push({ id: best.id, team, from: best.from });
  }
  for (const s of signed) {
    const rk = rookieById.get(s.id);
    if (rk) report.push(`${rk.tier} ${rk.driver.name} (${rk.driver.nationality}) graduates to ${teamName(s.team)}`);
    else if (s.from) report.push(`${nameOf(s.id)} is promoted from ${teamName(s.from)} to ${teamName(s.team)}`);
    else report.push(`${nameOf(s.id)} signs for ${teamName(s.team)}`);
  }

  // 6. Everyone develops (the player's growth is handled by career training), and cars regress and re-order.
  const finalIds = new Set([...grid.values()].flat());
  const existing = new Set(Object.keys(drivers));
  finalIds.forEach((id) => { if (id !== pid) ratings.drivers[id] = evolveDriver(ratings.drivers[id] ?? driverR(src, id), ageOf(id), rng); });
  ratings.form = {};
  const mean = [...grid.keys()].reduce((a, id) => a + teamR(src, id).racePace, 0) / Math.max(1, grid.size);
  const before = new Map([...grid.keys()].map((id) => [id, teamR(src, id).racePace]));
  [...grid.keys()].forEach((id) => { ratings.teams[id] = developTeam(teamR(src, id), mean, rng); });
  const swings = [...grid.keys()].map((id) => ({ id, d: ratings.teams[id].racePace - (before.get(id) ?? 0) })).sort((a, b) => b.d - a.d);
  if (swings.length > 3) report.push(`Car development: ${teamName(swings[0].id)} (${swings[0].d >= 0 ? "+" : ""}${swings[0].d.toFixed(1)}) make the biggest step, ${teamName(swings[swings.length - 1].id)} (${swings[swings.length - 1].d.toFixed(1)}) the biggest loss`);

  const entries: Season["entries"] = [];
  const nums = new Map(src.entries.map((e) => [e.driverId, e.number]));
  grid.forEach((ds, teamId) => ds.forEach((id) => entries.push({ driverId: id, teamId, number: nums.get(id) ?? rookieById.get(id)?.driver.number ?? drivers[id]?.number })));
  const newDrivers = [...finalIds].filter((id) => rookieById.has(id) && !existing.has(id)).map((id) => rookieById.get(id)!.driver);
  return { entries, report, newDrivers, ratings };
}

// ------------------------------------------------------------------ the public entry point

const isF1 = (s: Season) => !s.series && !/formula e|motogp/i.test(s.name);

/** Real next-year grid, calendar and car rankings from the library, when that season exists. */
function historicalItem(src: Season) {
  return isF1(src) ? libraryItems().find((i) => i.year === src.year + 1 && !i.series) : undefined;
}

function pickPlayerTeam(n: Season, src: Season, wanted: string | undefined, input: AdvanceInput, extraTeams: Team[]): { teamId: string; note?: string } {
  const ids = seasonTeamIds(n);
  const rec = (id: string) => extraTeams.find((t) => t.id === id) ?? input.teams[id];
  const rep = src.driverMode?.reputation ?? 50;
  const oldTeam = wanted ?? lineup(src, Math.max(1, src.races.length)).find((x) => x.driverId === src.driverMode?.driverId)?.teamId;
  if (oldTeam && ids.includes(oldTeam)) return { teamId: oldTeam };
  // Same constructor under a different id (rebrands keep the name).
  const oldName = oldTeam ? norm(rec(oldTeam)?.constructor ?? input.teams[oldTeam]?.constructor ?? "") : "";
  const byName = oldName ? ids.find((id) => norm(rec(id)?.constructor ?? "") === oldName) : undefined;
  if (byName) return { teamId: byName };
  // Otherwise the team at the same level of the grid, as far as reputation allows.
  const order = [...ids].sort((a, b) => teamR(n, b).racePace - teamR(n, a).racePace);
  const st = computeSeason(src);
  const oldRank = Math.max(0, st.teamStandings.findIndex((t) => t.id === oldTeam));
  const pct = st.teamStandings.length > 1 ? oldRank / (st.teamStandings.length - 1) : 0.5;
  let idx = Math.round(pct * (order.length - 1));
  while (idx < order.length - 1 && rep < 85 - (idx / Math.max(1, order.length - 1)) * 70) idx++;
  return { teamId: order[idx], note: `${rec(oldTeam ?? "")?.constructor ?? "Your old team"} are not on the ${n.year} grid, so you sign with ${rec(order[idx])?.constructor ?? order[idx]}` };
}

/** True when the next year exists in the library, so advancing pulls the authentic season instead of running the AI market. */
export const hasHistoricalNext = (s: Season) => !!historicalItem(s);

/**
 * Advance a season into the next one.
 * Historical years come from the library; anything else (custom seasons, post-2026) runs the AI market and rotates the calendar.
 */
export function advanceSeason(input: AdvanceInput): AdvanceResult {
  const src = input.season, rng = input.rng ?? Math.random;
  const c = src.driverMode;
  const pid = c?.driverId;
  const baseName = c ? `${stripSuffix(src.name)} · S${c.seasonNumber + 1}` : "";
  const item = historicalItem(src);

  if (item) {
    const built = item.build(input.drivers, input.teams);
    const n = careerSeasonCopy(built.season, baseName || built.season.name);
    n.year = built.season.year;
    n.offseason = undefined;
    const report = [`${n.year} Formula 1 World Championship: authentic calendar, car rankings and grid`];
    if (pid && c) {
      ensureRatings(n).drivers[pid] = { ...driverR(src, pid) };
      const seat = pickPlayerTeam(n, src, input.teamId, input, built.teams);
      if (seat.note) report.push(seat.note);
      const before = lineup(src, Math.max(1, src.races.length)).find((x) => x.driverId === pid)?.teamId;
      const displaced = n.entries.filter((e) => e.teamId === seat.teamId && e.driverId !== pid).slice(-1)[0];
      carryPlayerForward(n, src, seat.teamId, seat.teamId !== before);
      if (displaced && !n.entries.some((e) => e.driverId === displaced.driverId && e.teamId)) report.push(`${input.drivers[displaced.driverId]?.name ?? displaced.driverId} makes way for you at ${(built.teams.find((t) => t.id === seat.teamId) ?? input.teams[seat.teamId])?.constructor ?? seat.teamId}`);
      n.driverMode!.log = [...report.map((l) => `Off-season: ${l}`), ...n.driverMode!.log];
    }
    n.offseason = { mode: "historical", report };
    return { season: n, newDrivers: built.drivers, newTeams: built.teams, report, mode: "historical" };
  }

  // AI silly season for custom or post-2026 seasons.
  const playerTeam = pid ? input.teamId ?? lineup(src, Math.max(1, src.races.length)).find((x) => x.driverId === pid)?.teamId ?? seasonTeamIds(src)[0] : undefined;
  const market = runMarket(src, input, rng, pid, playerTeam);
  const n = careerSeasonCopy(src, baseName || `${src.year + 1} season`);
  const cal = rotateCalendar(src.races, rng);
  n.year = src.year + 1;
  n.races = cal.races;
  n.entries = market.entries;
  n.transfers = [];
  n.upgrades = [];
  n.ratings = market.ratings;
  n.teamIds = seasonTeamIds({ ...n, entries: market.entries, transfers: [] });
  delete n.templateYear;
  const report = [...market.report, ...cal.notes];
  if (pid && c && playerTeam) {
    const before = lineup(src, Math.max(1, src.races.length)).find((x) => x.driverId === pid)?.teamId;
    ensureRatings(n).drivers[pid] = { ...driverR(src, pid) };
    carryPlayerForward(n, src, playerTeam, playerTeam !== before);
    n.driverMode!.log = [...report.slice(0, 8).map((l) => `Off-season: ${l}`), ...n.driverMode!.log];
  }
  n.notes = `${src.year + 1} season generated by the off-season market.\n${report.join("\n")}`;
  n.offseason = { mode: "market", report };
  return { season: n, newDrivers: market.newDrivers, newTeams: [], report, mode: "market" };
}

