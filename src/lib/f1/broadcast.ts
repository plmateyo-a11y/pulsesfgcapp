import { gridFromQuali, isRaceDone, teamOf, type SeasonStats } from "./compute";
import { raceHighlights } from "./highlights";
import type { Race, Season } from "./types";

/** Pure data builders for the broadcast cards (starting grid, championship duel, weekend recap). */

export type Tyre = "soft" | "medium" | "hard";
export const TYRE_COLOR: Record<Tyre, string> = { soft: "#e8002d", medium: "#ffd12e", hard: "#f0f0f0" };

export interface GridSlot { pos: number; driverId: string; teamId: string | null; number: number | null; tyre: Tyre | null; time: string }

const bestQ = (race: Race, id: string) => { const q = race.quali.find((x) => x.driverId === id); return q ? q.q3 || q.q2 || q.q1 : ""; };

/** Starting grid in order, with team, car number, starting tyre and qualifying time. Empty until qualifying or a race exists. */
export function startingGrid(season: Season, race: Race): GridSlot[] {
  if (!race.quali.length && !race.results.length) return [];
  const round = season.races.indexOf(race) + 1;
  const grid = gridFromQuali(race);
  const ids = race.quali.length ? [...grid.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id) : race.results.filter((r) => r.grid != null).sort((a, b) => a.grid! - b.grid!).map((r) => r.driverId);
  return ids.map((driverId, i) => ({
    pos: i + 1, driverId, teamId: teamOf(season, driverId, round) ?? null,
    number: season.entries.find((e) => e.driverId === driverId)?.number ?? null,
    tyre: race.results.find((r) => r.driverId === driverId)?.startTyre ?? null,
    time: bestQ(race, driverId),
  }));
}

export interface DuelSide {
  driverId: string; teamId: string | null; position: number;
  points: number; wins: number; poles: number; podiums: number; fastestLaps: number;
  /** Cumulative points after each completed round. */
  trajectory: number[];
}
export interface Duel { a: DuelSide; b: DuelSide; rounds: { round: number; name: string }[]; gap: number }

/** Head-to-head of two title contenders (defaults to the top two) with a cumulative points trajectory. */
export function championshipDuel(season: Season, stats: SeasonStats, aId?: string, bId?: string): Duel | null {
  const [first, second] = stats.driverStandings;
  const a = aId ?? first?.id, b = bId ?? second?.id;
  if (!a || !b || a === b || !stats.drivers[a] || !stats.drivers[b]) return null;
  const rounds = season.races.map((r, i) => ({ r, round: i + 1 })).filter(({ r }) => isRaceDone(r)).map(({ r, round }) => ({ round, name: r.name }));
  const side = (id: string): DuelSide => {
    const d = stats.drivers[id];
    // History rows already include sprint points. Seasons that count only the best N results drop the rest as they go.
    const byRound = new Map(d.history.map((h) => [h.round, h.points]));
    const scored: number[] = [];
    const total = (pts: number) => { scored.push(pts); return [...scored].sort((x, y) => y - x).slice(0, season.points.bestResults).reduce((sum, v) => sum + v, 0); };
    return {
      driverId: id, teamId: d.teamIds.at(-1) ?? null, position: stats.driverStandings.findIndex((x) => x.id === id) + 1,
      points: d.points, wins: d.wins, poles: d.poles, podiums: d.podiums, fastestLaps: d.fl,
      trajectory: rounds.map(({ round }) => (byRound.has(round) ? total(byRound.get(round)!) : scored.length ? total(0) : 0)),
    };
  };
  const A = side(a), B = side(b);
  return { a: A, b: B, rounds, gap: A.points - B.points };
}

export interface Recap {
  race: Race; round: number;
  pole: { driverId: string; teamId: string | null; time: string } | null;
  podium: { pos: number; driverId: string; teamId: string | null; time: string }[];
  fastest: { driverId: string; teamId: string | null; time: string } | null;
  mover: { driverId: string; teamId: string | null; gained: number; from: number; to: number } | null;
}

/** Everything for a race-weekend poster: pole lap, podium, fastest lap and the biggest mover. Null until the race is done. */
export function weekendRecap(season: Season, race: Race): Recap | null {
  if (!isRaceDone(race)) return null;
  const round = season.races.indexOf(race) + 1;
  const team = (id: string) => teamOf(season, id, round) ?? null;
  const poleId = race.quali[0]?.driverId ?? race.results.find((r) => r.grid === 1)?.driverId;
  const { podium, mover } = raceHighlights(race);
  const fl = race.results.find((r) => r.fastestLap);
  const moverGrid = mover ? race.results.find((r) => r.driverId === mover.driverId)?.grid ?? mover.position : 0;
  return {
    race, round,
    pole: poleId ? { driverId: poleId, teamId: team(poleId), time: bestQ(race, poleId) } : null,
    podium: podium.map((p) => ({ pos: p.position, driverId: p.driverId, teamId: team(p.driverId), time: race.results[p.position - 1]?.time ?? "" })),
    fastest: fl ? { driverId: fl.driverId, teamId: team(fl.driverId), time: fl.fastestLapTime ?? "" } : null,
    mover: mover && mover.gained > 0 ? { driverId: mover.driverId, teamId: team(mover.driverId), gained: mover.gained, from: moverGrid, to: mover.position } : null,
  };
}
