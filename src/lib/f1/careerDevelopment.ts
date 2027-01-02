import { computeSeason, isRaceDone, lineup } from "./compute";
import { headToHead } from "./careerDepth";
import { driverR, ensureRatings, DRIVER_ERR } from "./sim";
import type { CareerDevelopment, DevelopmentActivity, DevelopmentAttribute, DevelopmentSnapshot, DriverRatings, Season } from "./types";

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const round = (n: number) => Math.round(n * 1000) / 1000;
export const DEVELOPMENT_ATTRIBUTES: [DevelopmentAttribute, string][] = [["qualiPace", "Qualifying"], ["racePace", "Race pace"], ["consistency", "Consistency"], ["overtaking", "Racecraft"], ["defending", "Defending"], ["tires", "Tyre management"], ["wet", "Wet weather"], ["starts", "Race starts"], ["feedback", "Technical feedback"]];
const keys = DEVELOPMENT_ATTRIBUTES.map(([k]) => k);
/** Stable driver identity produces individual, reproducible talent and longevity. */
export function developmentSeed(id: string, salt: string) {
  let h = 2166136261;
  for (const char of `${id}:${salt}`) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
export const ability = (r: DriverRatings) => (r.qualiPace + r.racePace * 2 + r.consistency + r.overtaking + r.tires) / 6;
export function careerStage(age: number) {
  return age < 20 ? "Learning & adaptation" : age < 24 ? "Rapid development" : age < 28 ? "Peak development" : age < 33 ? "Established prime" : age < 37 ? "Veteran" : "Late career";
}
/** Age is a tendency, adjusted by individual longevity; not a fixed retirement date. */
export function ageDevelopment(age: number, talent: number) {
  const effective = age - (talent - 75) / 12;
  return effective < 20 ? 0.85 : effective < 24 ? 1.25 : effective < 28 ? 1 : effective < 33 ? 0.28 : effective < 37 ? 0.04 : 0;
}
export function ageDecline(age: number, talent: number) {
  const effective = age - Math.max(0, talent - 75) / 10;
  return effective <= 32 ? 0 : effective < 37 ? (effective - 32) * 0.11 : 0.55 + (effective - 37) * 0.16;
}
function snapshot(s: Season, d: CareerDevelopment, at: number): DevelopmentSnapshot {
  const r = driverR(s, s.driverMode!.driverId);
  return { year: s.year, season: s.driverMode!.seasonNumber, round: at, age: d.age, ability: ability(r), form: d.form,
    ratings: Object.fromEntries(keys.map((k) => [k, k === "feedback" ? d.feedback : r[k]])) as DevelopmentSnapshot["ratings"] };
}
/** Lazy, non-destructive migration: mark archived weekends as processed without replaying their rewards. */
export function ensureDevelopment(s: Season, age?: number, archive: Season[] = [], estimated = true): CareerDevelopment {
  const c = s.driverMode!;
  if (c.development) return c.development;
  const r = driverR(s, c.driverId);
  const past = archive.filter((x) => x.id !== s.id && x.driverMode?.id === c.id && x.driverMode.seasonNumber < c.seasonNumber);
  const currentStarts = s.races.filter((x) => isRaceDone(x) && x.results.some((v) => v.driverId === c.driverId)).length;
  const actualAge = clamp(age ?? 21 + c.seasonNumber - 1, 16, 80);
  const talent = 65 + developmentSeed(c.driverId, "talent") * 32;
  const headroom = actualAge < 24 ? 8 + (talent - 65) * 0.3 : actualAge < 28 ? 4 : 1.5;
  const potential = Math.max(ability(r), Math.min(98, ability(r) + headroom));
  const ceilings = Object.fromEntries(keys.map((k) => {
    const now = k === "feedback" ? r.experience * 0.65 : r[k];
    return [k, Math.max(now, Math.min(98, potential + (developmentSeed(c.driverId, k) - 0.5) * 7))];
  })) as CareerDevelopment["ceilings"];
  const d: CareerDevelopment = { version: 1, age: actualAge, ageEstimated: estimated, talent, potential,
    rate: 0.65 + developmentSeed(c.driverId, "rate") * 0.75, ceilings,
    speeds: Object.fromEntries(keys.map((k) => [k, 0.65 + developmentSeed(c.driverId, `speed-${k}`) * 0.7])) as CareerDevelopment["speeds"],
    confidence: c.morale, form: clamp(s.ratings?.form[c.driverId] ?? 0, -5, 5), experience: r.experience,
    starts: currentStarts + past.reduce((n, x) => n + x.races.filter((q) => isRaceDone(q) && q.results.some((v) => v.driverId === c.driverId)).length, 0),
    feedback: clamp(r.experience * 0.65), processed: s.races.filter(isRaceDone).map((x) => `${s.year}:${x.id}`), trainingFor: null,
    milestones: [], history: [], seasons: [] };
  c.development = d;
  d.history.push(snapshot(s, d, currentStarts));
  // Preserve historical results as history, not retroactive skill bonuses.
  for (const p of past.sort((a, b) => a.year - b.year)) {
    recordSeason(p, d);
    d.history.unshift(snapshot(p, { ...d, age: actualAge - (s.year - p.year) }, p.races.filter(isRaceDone).length));
  }
  const archived = [...past, s];
  if (archived.some((x) => (computeSeason(x).drivers[c.driverId]?.points ?? 0) > 0)) d.milestones.push("First points finish");
  for (const [limit, label] of [[3, "First podium"], [1, "First victory"]] as const) {
    if (archived.some((x) => x.races.some((q) => isRaceDone(q) && q.results.slice(0, limit).some((v) => v.driverId === c.driverId && v.status === "FIN")))) d.milestones.push(label);
  }
  if (archived.some((x) => x.races.some((q) => isRaceDone(q) && q.quali[0]?.driverId === c.driverId))) d.milestones.push("First pole position");
  for (const p of archived) if (!p.races.some((x) => x.status === "scheduled") && computeSeason(p).completed > 0) {
    recordSeason(p, d);
    if (!d.milestones.includes("Completed a full season")) d.milestones.push("Completed a full season");
    if (computeSeason(p).driverStandings[0]?.id === c.driverId && !d.milestones.includes("First championship")) d.milestones.push("First championship");
  }
  for (const n of [50, 100, 200]) if (d.starts >= n) d.milestones.push(`${n} Grand Prix starts`);
  return d;
}
/** Gains become smaller with experience, high ratings and proximity to the individual ceiling. */
export function attributeGain(current: number, ceiling: number, d: Pick<CareerDevelopment, "age" | "talent" | "rate" | "experience">, speed: number, exposure: number) {
  const room = Math.max(0, ceiling - current);
  return Math.min(room, exposure * d.rate * speed * ageDevelopment(d.age, d.talent) * Math.min(1, room / 15) * Math.max(0.12, (105 - current) / 35) * (1 - d.experience / 140));
}
function develop(s: Season, d: CareerDevelopment, k: DevelopmentAttribute, exposure: number, decline = 0) {
  const ratings = ensureRatings(s), id = s.driverMode!.driverId;
  const r = { ...driverR(s, id) }, now = k === "feedback" ? d.feedback : r[k];
  const value = round(clamp(now + attributeGain(now, d.ceilings[k], d, d.speeds[k], exposure) - decline));
  if (k === "feedback") d.feedback = value; else { r[k] = value; ratings.drivers[id] = r; }
}
export const DEVELOPMENT_ACTIVITIES: { id: DevelopmentActivity; label: string; description: string; attributes: DevelopmentAttribute[]; fitness: number; confidence: number }[] = [
  { id: "simulator", label: "Simulator training", description: "Qualifying and wet-weather practice · −4 fitness", attributes: ["qualiPace", "wet"], fitness: -4, confidence: 0 },
  { id: "physical", label: "Physical preparation", description: "Restore 8 fitness · no direct skill gain", attributes: [], fitness: 8, confidence: 0 },
  { id: "racecraft", label: "Racecraft training", description: "Overtaking, defending and tyres · −6 fitness", attributes: ["overtaking", "defending", "tires"], fitness: -6, confidence: 0 },
  { id: "qualifying", label: "Qualifying practice", description: "One-lap focus and starts · −5 fitness", attributes: ["qualiPace", "starts"], fitness: -5, confidence: 0 },
  { id: "technical", label: "Technical understanding", description: "Feedback and tyre management · −3 fitness", attributes: ["feedback", "tires"], fitness: -3, confidence: 0 },
  { id: "mental", label: "Mental preparation", description: "Confidence +4, consistency practice · no fitness recovery", attributes: ["consistency"], fitness: 0, confidence: 4 },
];
/** One activity per scheduled weekend: no stockpiling resources or repeat-click upgrades. */
export function trainingAvailable(s: Season) {
  const c = s.driverMode, race = s.races.find((x) => x.status === "scheduled");
  return !!c && !!race && c.development?.trainingFor !== `${s.year}:${race.id}`;
}
export function trainActivity(s: Season, activity: DevelopmentActivity) {
  const c = s.driverMode; if (!c || !trainingAvailable(s)) return false;
  const a = DEVELOPMENT_ACTIVITIES.find((x) => x.id === activity); if (!a) return false;
  if (a.fitness < 0 && c.fitness + a.fitness < 30) return false;
  const d = ensureDevelopment(s), race = s.races.find((x) => x.status === "scheduled")!;
  a.attributes.forEach((k) => develop(s, d, k, 0.12 / Math.max(1, a.attributes.length)));
  c.fitness = clamp(c.fitness + a.fitness, 30, 100); d.confidence = clamp(d.confidence + a.confidence);
  d.trainingFor = `${s.year}:${race.id}`;
  c.log.unshift(`Development: ${a.label} — gradual progress, one activity this weekend`);
  return true;
}
function milestone(s: Season, d: CareerDevelopment, id: string) {
  if (d.milestones.includes(id)) return;
  d.milestones.push(id); d.confidence = clamp(d.confidence + 2); d.experience = clamp(d.experience + 0.25);
  s.driverMode!.log.unshift(`Milestone: ${id}`);
}
function recordSeason(s: Season, d: CareerDevelopment) {
  const c = s.driverMode!, stats = computeSeason(s), entry = stats.driverStandings.find((x) => x.id === c.driverId);
  if (d.seasons.some((x) => x.season === c.seasonNumber)) return;
  const results = s.races.filter(isRaceDone).map((x) => x.results.findIndex((v) => v.driverId === c.driverId && v.status === "FIN"));
  d.seasons.push({ year: s.year, season: c.seasonNumber, starts: s.races.filter((x) => isRaceDone(x) && x.results.some((v) => v.driverId === c.driverId)).length,
    points: entry?.points ?? 0, wins: results.filter((x) => x === 0).length, podiums: results.filter((x) => x >= 0 && x < 3).length,
    position: entry ? stats.driverStandings.indexOf(entry) + 1 : 0 });
}
/** Applied exactly once, after permanent ratings are restored from weekend boosts. */
export function afterDevelopmentRace(s: Season, raceId: string, wet = false) {
  if (!s.driverMode) return false;
  const d = ensureDevelopment(s), c = s.driverMode, race = s.races.find((x) => x.id === raceId);
  const key = `${s.year}:${raceId}`;
  if (!race || !isRaceDone(race) || d.processed.includes(key)) return false;
  d.processed.push(key);
  const idx = race.results.findIndex((x) => x.driverId === c.driverId), row = race.results[idx];
  if (!row) return false;
  d.starts++; const at = s.races.indexOf(race) + 1;
  const mate = lineup(s, at).find((x) => x.driverId !== c.driverId && x.teamId === lineup(s, at).find((v) => v.driverId === c.driverId)?.teamId);
  const mi = mate ? race.results.findIndex((x) => x.driverId === mate.driverId) : -1;
  const qi = race.quali.findIndex((x) => x.driverId === c.driverId), mq = mate ? race.quali.findIndex((x) => x.driverId === mate.driverId) : -1;
  const error = !!row.reason && DRIVER_ERR.includes(row.reason), finished = row.status === "FIN";
  const stats = computeSeason(s), team = lineup(s, at).find((v) => v.driverId === c.driverId)?.teamId;
  const teamRank = stats.teamStandings.findIndex((x) => x.id === team);
  const expected = teamRank >= 0 ? teamRank * 2 + 2 : race.results.length / 2;
  const championship = stats.driverStandings.findIndex((x) => x.id === c.driverId) + 1;
  const raceEdge = finished ? clamp((expected - idx - 1) / 6, -1, 1) + (mi >= 0 ? idx < mi ? 0.6 : -0.6 : 0) : error ? -1.5 : -0.2;
  const qualiEdge = qi >= 0 && mq >= 0 ? qi < mq ? 0.35 : -0.35 : 0;
  const championshipEdge = championship > 0 ? clamp((expected - championship) / 20, -0.25, 0.25) : 0;
  const signal = clamp(raceEdge + qualiEdge + championshipEdge, -2, 2);
  d.confidence = clamp(d.confidence + signal * 2.5 + (60 - d.confidence) * 0.04);
  d.form = round(clamp(d.form * 0.72 + signal * 0.65 + (d.confidence - 60) / 100, -5, 5));
  ensureRatings(s).form[c.driverId] = d.form;
  const rounds = Math.max(12, s.races.filter((x) => x.status !== "cancelled").length);
  keys.forEach((k) => {
    const relevant = k === "qualiPace" ? qi >= 0 : k === "wet" ? wet : finished;
    develop(s, d, k, (relevant ? 1.8 : 0.6) / rounds * (error ? 0.7 : 1), ageDecline(d.age, d.talent) / rounds * (k === "feedback" ? 0.1 : k === "tires" ? 0.5 : 1));
  });
  d.experience = round(clamp(d.experience + (100 - d.experience) * 0.0025));
  const ratings = ensureRatings(s), r = { ...driverR(s, c.driverId) };
  r.experience = Math.max(r.experience, d.experience); r.mistakeRate = clamp(r.mistakeRate - (100 - d.experience) * 0.0004);
  ratings.drivers[c.driverId] = r;
  if ((stats.drivers[c.driverId]?.points ?? 0) > 0) milestone(s, d, "First points finish");
  if (finished && idx < 3) milestone(s, d, "First podium");
  if (finished && idx === 0) milestone(s, d, "First victory");
  if (qi === 0) milestone(s, d, "First pole position");
  for (const n of [50, 100, 200]) if (d.starts >= n) milestone(s, d, `${n} Grand Prix starts`);
  if (!s.races.some((x) => x.status === "scheduled")) {
    recordSeason(s, d); milestone(s, d, "Completed a full season");
    if (stats.driverStandings[0]?.id === c.driverId && stats.completed > 0) milestone(s, d, "First championship");
    const h = headToHead(s, c.driverId);
    if (h.mateId && h.points > h.matePoints && driverR(s, h.mateId).experience >= 60) milestone(s, d, "Beat an established teammate");
  }
  d.history.push(snapshot(s, d, at));
  return true;
}
/** Off-season carry is a clone, not another reward calculation; ratings survive historical template changes. */
export function carryDevelopment(n: Season, s: Season) {
  const source = structuredClone(s), old = ensureDevelopment(source);
  const d = structuredClone(old); d.age += Math.max(1, n.year - s.year); d.form *= 0.5; d.trainingFor = null;
  n.driverMode!.development = d;
  ensureRatings(n).drivers[n.driverMode!.driverId] = { ...driverR(s, s.driverMode!.driverId) };
  ensureRatings(n).form[n.driverMode!.driverId] = d.form;
  d.history.push(snapshot(n, d, 0));
}
