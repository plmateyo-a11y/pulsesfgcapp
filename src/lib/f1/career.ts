import { computeSeason, isSeasonComplete } from "./compute";
import type { Season } from "./types";

export function driverCareer(seasons: Season[], driverId: string) {
  const sorted = [...seasons].sort((a, b) => a.year - b.year);
  const tot = { starts: 0, wins: 0, podiums: 0, poles: 0, fl: 0, points: 0, titles: 0, seasons: 0 };
  const timeline: { seasonId: string; year: number; name: string; teamIds: string[]; pos: number; points: number }[] = [];
  sorted.forEach((s) => {
    if (!s.entries.some((e) => e.driverId === driverId)) return;
    const st = computeSeason(s);
    const d = st.drivers[driverId];
    if (!d) return;
    const pos = st.driverStandings.findIndex((x) => x.id === driverId) + 1;
    tot.starts += d.starts; tot.wins += d.wins; tot.podiums += d.podiums; tot.poles += d.poles; tot.fl += d.fl; tot.points += d.points; tot.seasons++;
    if (pos === 1 && isSeasonComplete(st)) tot.titles++;
    const teams = [...new Set(d.history.map((h) => h.teamId).filter(Boolean))] as string[];
    timeline.push({ seasonId: s.id, year: s.year, name: s.name, teamIds: teams, pos, points: d.points });
  });
  return { tot, timeline };
}

export function teamCareer(seasons: Season[], teamId: string) {
  const sorted = [...seasons].sort((a, b) => a.year - b.year);
  const tot = { starts: 0, wins: 0, podiums: 0, poles: 0, fl: 0, points: 0, dnf: 0, titles: 0, seasons: 0 };
  const timeline: { seasonId: string; year: number; pos: number; points: number; wins: number; driverIds: string[] }[] = [];
  sorted.forEach((s) => {
    const st = computeSeason(s);
    const t = st.teams[teamId];
    if (!t) return;
    const pos = st.teamStandings.findIndex((x) => x.id === teamId) + 1;
    tot.starts += t.starts; tot.wins += t.wins; tot.podiums += t.podiums; tot.poles += t.poles; tot.fl += t.fl; tot.points += t.points; tot.dnf += t.dnf; tot.seasons++;
    if (pos === 1 && isSeasonComplete(st)) tot.titles++;
    timeline.push({ seasonId: s.id, year: s.year, pos, points: t.points, wins: t.wins, driverIds: t.driverIds });
  });
  return { tot, timeline };
}
