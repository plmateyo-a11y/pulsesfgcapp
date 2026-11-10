import type { PointsSystem, Race, Result, Season, Status } from "./types";

export function teamOf(season: Season, driverId: string, round: number): string | null {
  let team = season.entries.find((e) => e.driverId === driverId)?.teamId ?? null;
  const ts = season.transfers
    .filter((t) => t.driverId === driverId && t.effectiveRound <= round)
    .sort((a, b) => a.effectiveRound - b.effectiveRound);
  for (const t of ts) team = t.toTeamId;
  return team;
}

export function lineup(season: Season, round: number) {
  return season.entries
    .map((e) => ({ driverId: e.driverId, teamId: teamOf(season, e.driverId, round) }))
    .filter((x): x is { driverId: string; teamId: string } => !!x.teamId);
}

export function seasonTeamIds(season: Season): string[] {
  const s = new Set(season.teamIds);
  season.entries.forEach((e) => e.teamId && s.add(e.teamId));
  season.transfers.forEach((t) => t.toTeamId && s.add(t.toTeamId));
  return [...s];
}

export function resultPoints(ps: PointsSystem, r: Result, idx: number, sprint = false): number {
  if (r.pointsOverride != null) return r.pointsOverride;
  if (r.status !== "FIN") return 0;
  const table = sprint ? ps.sprint : ps.race;
  let p = table[idx] ?? 0;
  if (!sprint && r.fastestLap && ps.fastestLap && idx < ps.flTopN) p += ps.fastestLap;
  if (!sprint && r.grid === 1 && ps.pole) p += ps.pole;
  return p;
}

export const isRaceDone = (r: Race) => r.status !== "cancelled" && r.results.length > 0;

/** Starting grid derived from qualifying order + grid penalties. */
export function gridFromQuali(race: Race): Map<string, number> {
  const arr = race.quali
    .map((q, i) => ({ id: q.driverId, k: i + 1 + (q.penalty || 0), i }))
    .sort((a, b) => a.k - b.k || a.i - b.i);
  return new Map(arr.map((a, i) => [a.id, i + 1]));
}

export function syncGrid(race: Race) {
  if (!race.quali.length) return;
  const g = gridFromQuali(race);
  race.results.forEach((r) => {
    if (g.has(r.driverId)) r.grid = g.get(r.driverId)!;
  });
}

export interface HistoryRow {
  raceId: string;
  round: number;
  name: string;
  country: string;
  teamId: string | null;
  quali: number | null;
  grid: number | null;
  pos: number | null;
  status: Status | null;
  points: number;
  sprintPoints: number;
  fl: boolean;
}

export interface DriverStat {
  id: string;
  starts: number;
  wins: number;
  seconds: number;
  thirds: number;
  podiums: number;
  poles: number;
  fl: number;
  points: number;
  dnf: number;
  dns: number;
  dsq: number;
  finishes: number[];
  best: number | null;
  worst: number | null;
  avg: number | null;
  avgQuali: number | null;
  bestQuali: number | null;
  laps: number;
  lapsLed: number;
  posCounts: number[];
  teamIds: string[];
  history: HistoryRow[];
}

export interface TeamStat {
  id: string;
  starts: number;
  wins: number;
  podiums: number;
  poles: number;
  fl: number;
  points: number;
  dnf: number;
  doublePodiums: number;
  oneTwos: number;
  avg: number | null;
  best: number | null;
  posCounts: number[];
  driverIds: string[];
  perRace: { raceId: string; best: number | null; status: Status | null; points: number }[];
}

const emptyDriver = (id: string): DriverStat => ({
  id, starts: 0, wins: 0, seconds: 0, thirds: 0, podiums: 0, poles: 0, fl: 0, points: 0, dnf: 0, dns: 0, dsq: 0,
  finishes: [], best: null, worst: null, avg: null, avgQuali: null, bestQuali: null, laps: 0, lapsLed: 0,
  posCounts: [], teamIds: [], history: [],
});

const emptyTeam = (id: string): TeamStat => ({
  id, starts: 0, wins: 0, podiums: 0, poles: 0, fl: 0, points: 0, dnf: 0, doublePodiums: 0, oneTwos: 0,
  avg: null, best: null, posCounts: [], driverIds: [], perRace: [],
});

function countback(a: { points: number; posCounts: number[] }, b: { points: number; posCounts: number[] }) {
  if (b.points !== a.points) return b.points - a.points;
  const n = Math.max(a.posCounts.length, b.posCounts.length);
  for (let i = 0; i < n; i++) {
    const d = (b.posCounts[i] || 0) - (a.posCounts[i] || 0);
    if (d) return d;
  }
  return 0;
}

export interface SeasonStats {
  drivers: Record<string, DriverStat>;
  teams: Record<string, TeamStat>;
  driverStandings: DriverStat[];
  teamStandings: TeamStat[];
  completed: number;
  total: number;
  /** per-race points per driver (for standings matrix) */
}

export function computeSeason(season: Season): SeasonStats {
  const drivers: Record<string, DriverStat> = {};
  const teams: Record<string, TeamStat> = {};
  const D = (id: string) => (drivers[id] ??= emptyDriver(id));
  const T = (id: string) => (teams[id] ??= emptyTeam(id));
  season.entries.forEach((e) => D(e.driverId));
  seasonTeamIds(season).forEach((t) => T(t));
  const qualiSum: Record<string, number[]> = {};

  season.races.forEach((race, ri) => {
    const round = ri + 1;
    const done = isRaceDone(race);
    const qIdx = new Map(race.quali.map((q, i) => [q.driverId, i + 1]));
    const resIdx = new Map(race.results.map((r, i) => [r.driverId, i]));
    const sprintPts = new Map<string, number>();
    if (race.sprint && race.status !== "cancelled")
      race.sprintResults.forEach((r, i) => sprintPts.set(r.driverId, resultPoints(season.points, r, i, true)));

    // history rows for every season entrant who had a team that round
    season.entries.forEach((e) => {
      const teamId = teamOf(season, e.driverId, round);
      const idx = resIdx.get(e.driverId);
      const r = idx != null ? race.results[idx] : undefined;
      if (!teamId && !r) return;
      const pts = r && idx != null && done ? resultPoints(season.points, r, idx) : 0;
      const sp = sprintPts.get(e.driverId) ?? 0;
      D(e.driverId).history.push({
        raceId: race.id, round, name: race.name, country: race.country, teamId,
        quali: qIdx.get(e.driverId) ?? null, grid: r?.grid ?? null,
        pos: r ? idx! + 1 : null, status: r?.status ?? null, points: pts + sp, sprintPoints: sp, fl: !!r?.fastestLap,
      });
    });

    if (!done) return;
    const teamRace: Record<string, { best: number | null; status: Status | null; points: number; podiums: number; pos: number[] }> = {};
    race.results.forEach((r, i) => {
      const d = D(r.driverId);
      const teamId = teamOf(season, r.driverId, round);
      const pos = i + 1;
      const pts = resultPoints(season.points, r, i) + (sprintPts.get(r.driverId) ?? 0);
      d.points += pts;
      if (teamId && !d.teamIds.includes(teamId)) d.teamIds.push(teamId);
      if (r.status !== "DNS") d.starts++;
      if (r.grid === 1) d.poles++;
      if (r.fastestLap) d.fl++;
      d.laps += r.laps || 0;
      d.lapsLed += r.lapsLed || 0;
      if (qIdx.has(r.driverId)) (qualiSum[r.driverId] ??= []).push(qIdx.get(r.driverId)!);
      if (r.status === "DNF") d.dnf++;
      if (r.status === "DNS") d.dns++;
      if (r.status === "DSQ") d.dsq++;
      if (r.status === "FIN") {
        d.finishes.push(pos);
        d.posCounts[pos - 1] = (d.posCounts[pos - 1] || 0) + 1;
        if (pos === 1) d.wins++;
        if (pos === 2) d.seconds++;
        if (pos === 3) d.thirds++;
        if (pos <= 3) d.podiums++;
      }
      if (!teamId) return;
      const t = T(teamId);
      if (!t.driverIds.includes(r.driverId)) t.driverIds.push(r.driverId);
      const tr = (teamRace[teamId] ??= { best: null, status: null, points: 0, podiums: 0, pos: [] });
      t.points += pts;
      tr.points += pts;
      if (r.status !== "DNS") t.starts++;
      if (r.grid === 1) t.poles++;
      if (r.fastestLap) t.fl++;
      if (r.status === "DNF") t.dnf++;
      if (r.status === "FIN") {
        tr.pos.push(pos);
        t.posCounts[pos - 1] = (t.posCounts[pos - 1] || 0) + 1;
        if (pos === 1) t.wins++;
        if (pos <= 3) { t.podiums++; tr.podiums++; }
        if (tr.best == null || pos < tr.best) { tr.best = pos; tr.status = "FIN"; }
      } else if (tr.best == null && !tr.status) tr.status = r.status;
    });
    // sprint-only points for drivers not in GP results
    sprintPts.forEach((p, id) => {
      if (resIdx.has(id)) return;
      D(id).points += p;
      const tid = teamOf(season, id, round);
      if (tid) T(tid).points += p;
    });
    Object.entries(teamRace).forEach(([tid, tr]) => {
      const t = T(tid);
      if (tr.podiums >= 2) t.doublePodiums++;
      if (tr.pos.includes(1) && tr.pos.includes(2)) t.oneTwos++;
      t.perRace.push({ raceId: race.id, best: tr.best, status: tr.best ? "FIN" : tr.status, points: tr.points });
    });
  });

  Object.values(drivers).forEach((d) => {
    if (season.points.bestResults && season.points.bestResults > 0) {
      d.points = d.history.map((h) => h.points).sort((a, b) => b - a).slice(0, season.points.bestResults).reduce((sum, p) => sum + p, 0);
    }
    if (d.finishes.length) {
      d.best = Math.min(...d.finishes);
      d.worst = Math.max(...d.finishes);
      d.avg = d.finishes.reduce((a, b) => a + b, 0) / d.finishes.length;
    }
    const q = qualiSum[d.id];
    if (q?.length) {
      d.avgQuali = q.reduce((a, b) => a + b, 0) / q.length;
      d.bestQuali = Math.min(...q);
    }
  });
  Object.values(teams).forEach((t) => {
    const all: number[] = [];
    t.posCounts.forEach((c, i) => { for (let k = 0; k < (c || 0); k++) all.push(i + 1); });
    if (all.length) { t.best = Math.min(...all); t.avg = all.reduce((a, b) => a + b, 0) / all.length; }
  });

  return {
    drivers,
    teams,
    driverStandings: Object.values(drivers).filter((d) => d.history.length || d.starts).sort(countback),
    teamStandings: Object.values(teams).sort(countback),
    completed: season.races.filter(isRaceDone).length,
    total: season.races.filter((r) => r.status !== "cancelled").length,
  };
}

export function isSeasonComplete(s: SeasonStats) {
  return s.total > 0 && s.completed === s.total;
}
