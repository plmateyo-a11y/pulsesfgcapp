import { computeSeason } from "./compute";
import type { Season, Team } from "./types";

export type ComparisonMetric = "points" | "wins" | "podiums";
export function compareSeasons(a: Season, b: Season, mode: "drivers" | "teams", metric: ComparisonMetric, teams: Record<string, Team>, perRace = false) {
  const collect = (season: Season) => {
    const stats = computeSeason(season);
    const values = new Map<string, { id: string; value: number }>();
    const rows = mode === "drivers" ? stats.driverStandings : stats.teamStandings;
    rows.forEach((row) => {
      const key = mode === "drivers" ? row.id : teams[row.id]?.constructor.trim().toLowerCase() || row.id;
      const value = perRace ? (stats.completed ? row[metric] / stats.completed : 0) : row[metric];
      const previous = values.get(key);
      values.set(key, { id: previous?.id ?? row.id, value: (previous?.value ?? 0) + value });
    });
    return values;
  };
  const left = collect(a), right = collect(b);
  return [...new Set([...left.keys(), ...right.keys()])].map((key) => ({ key, leftId: left.get(key)?.id, rightId: right.get(key)?.id, left: left.get(key)?.value ?? null, right: right.get(key)?.value ?? null }))
    .sort((x, y) => Math.max(y.left ?? 0, y.right ?? 0) - Math.max(x.left ?? 0, x.right ?? 0));
}