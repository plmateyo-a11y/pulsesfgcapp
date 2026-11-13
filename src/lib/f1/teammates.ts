import { teamOf } from "./compute";
import type { Season } from "./types";

export interface TeammateDuel { teamId: string; a: string; b: string; race: [number, number]; quali: [number, number]; races: number }

/** Head-to-head between drivers sharing a team in completed races: race = better classification, quali = better grid slot. */
export function teammateDuels(season: Season): TeammateDuel[] {
  const map = new Map<string, TeammateDuel>();
  season.races.forEach((race, i) => {
    if (race.status !== "completed") return;
    const byTeam = new Map<string, number[]>();
    race.results.forEach((r, idx) => { const t = teamOf(season, r.driverId, i + 1); if (t) byTeam.set(t, [...(byTeam.get(t) ?? []), idx]); });
    byTeam.forEach((idxs, teamId) => {
      for (let x = 0; x < idxs.length; x++) for (let y = x + 1; y < idxs.length; y++) {
        const [ra, rb] = [race.results[idxs[x]], race.results[idxs[y]]].sort((p, q) => p.driverId.localeCompare(q.driverId));
        const key = `${teamId}|${ra.driverId}|${rb.driverId}`;
        const d = map.get(key) ?? { teamId, a: ra.driverId, b: rb.driverId, race: [0, 0], quali: [0, 0], races: 0 };
        d.races++;
        const ia = race.results.indexOf(ra), ib = race.results.indexOf(rb);
        d.race[ia < ib ? 0 : 1]++;
        if (ra.grid && rb.grid) d.quali[ra.grid < rb.grid ? 0 : 1]++;
        map.set(key, d);
      }
    });
  });
  return [...map.values()].sort((p, q) => q.races - p.races);
}
