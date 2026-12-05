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

export interface CareerSeasonDetail {
  seasonId: string;
  year: number;
  name: string;
  teamIds: string[];
  pos: number;
  points: number;
  starts: number;
  wins: number;
  podiums: number;
  poles: number;
  fl: number;
  dnf: number;
  lapsLed: number;
  avg: number | null;
  best: number | null;
  avgQuali: number | null;
  completed: number;
  total: number;
  champion: boolean;
}

/** Full driver history derived from raw results; no career statistics are persisted. */
export function driverCareerDetails(seasons: Season[], driverId: string) {
  const sorted = [...seasons].filter((s) => s.entries.some((e) => e.driverId === driverId)).sort((a, b) => a.year - b.year || a.createdAt - b.createdAt);
  const tot = { seasons: 0, starts: 0, wins: 0, podiums: 0, poles: 0, fl: 0, points: 0, titles: 0, dnf: 0, dns: 0, dsq: 0, laps: 0, lapsLed: 0, pointsFinishes: 0 };
  const timeline: CareerSeasonDetail[] = [];
  const stintMap = new Map<string, { teamId: string; seasons: number; starts: number; wins: number; podiums: number; points: number; firstYear: number; lastYear: number }>();
  const milestones: { label: string; seasonId: string; year: number; raceId: string; race: string; detail: string }[] = [];
  let finishSum = 0, finishCount = 0, qualiSum = 0, qualiCount = 0, bestQuali: number | null = null;

  sorted.forEach((s) => {
    const st = computeSeason(s);
    const d = st.drivers[driverId];
    if (!d) return;
    const pos = st.driverStandings.findIndex((x) => x.id === driverId) + 1;
    const complete = isSeasonComplete(st);
    const champion = pos === 1 && complete;
    tot.seasons++;
    tot.starts += d.starts; tot.wins += d.wins; tot.podiums += d.podiums; tot.poles += d.poles; tot.fl += d.fl; tot.points += d.points;
    tot.titles += Number(champion); tot.dnf += d.dnf; tot.dns += d.dns; tot.dsq += d.dsq; tot.laps += d.laps; tot.lapsLed += d.lapsLed;
    finishSum += d.finishes.reduce((a, b) => a + b, 0); finishCount += d.finishes.length;
    const quali = d.history.map((h) => h.quali).filter((q): q is number => q != null);
    qualiSum += quali.reduce((a, b) => a + b, 0); qualiCount += quali.length;
    if (d.bestQuali != null) bestQuali = bestQuali == null ? d.bestQuali : Math.min(bestQuali, d.bestQuali);
    const teamIds = [...new Set(d.history.map((h) => h.teamId).filter(Boolean))] as string[];
    timeline.push({ seasonId: s.id, year: s.year, name: s.name, teamIds, pos, points: d.points, starts: d.starts, wins: d.wins, podiums: d.podiums, poles: d.poles, fl: d.fl, dnf: d.dnf, lapsLed: d.lapsLed, avg: d.avg, best: d.best, avgQuali: d.avgQuali, completed: st.completed, total: st.total, champion });

    d.history.forEach((h) => {
      if (h.points > 0) tot.pointsFinishes++;
      if (!h.teamId) return;
      const stint = stintMap.get(h.teamId) ?? { teamId: h.teamId, seasons: 0, starts: 0, wins: 0, podiums: 0, points: 0, firstYear: s.year, lastYear: s.year };
      stint.starts += h.status && h.status !== "DNS" ? 1 : 0;
      stint.wins += Number(h.status === "FIN" && h.pos === 1);
      stint.podiums += Number(h.status === "FIN" && h.pos != null && h.pos <= 3);
      stint.points += h.points;
      stint.lastYear = s.year;
      stintMap.set(h.teamId, stint);
      if (h.status == null) return;
      if (h.pos === 1 && h.status === "FIN" && !milestones.some((m) => m.label === "First victory")) milestones.push({ label: "First victory", seasonId: s.id, year: s.year, raceId: h.raceId, race: h.name, detail: `Round ${h.round}` });
      if (h.pos != null && h.pos <= 3 && h.status === "FIN" && !milestones.some((m) => m.label === "First podium")) milestones.push({ label: "First podium", seasonId: s.id, year: s.year, raceId: h.raceId, race: h.name, detail: `P${h.pos} · Round ${h.round}` });
      if (h.grid === 1 && !milestones.some((m) => m.label === "First pole")) milestones.push({ label: "First pole", seasonId: s.id, year: s.year, raceId: h.raceId, race: h.name, detail: `Round ${h.round}` });
      if (h.fl && !milestones.some((m) => m.label === "First fastest lap")) milestones.push({ label: "First fastest lap", seasonId: s.id, year: s.year, raceId: h.raceId, race: h.name, detail: `Round ${h.round}` });
    });
    if (!milestones.some((m) => m.label === "Debut") && d.history.length) {
      const h = d.history[0];
      milestones.push({ label: "Debut", seasonId: s.id, year: s.year, raceId: h.raceId, race: h.name, detail: `Round ${h.round}` });
    }
  });

  const stints = [...stintMap.values()].map((stint) => ({ ...stint, seasons: new Set(timeline.filter((t) => t.year >= stint.firstYear && t.year <= stint.lastYear && t.teamIds.includes(stint.teamId)).map((t) => t.seasonId)).size })).sort((a, b) => b.starts - a.starts || b.points - a.points);
  const bestPoints = [...timeline].sort((a, b) => b.points - a.points)[0];
  const bestWins = [...timeline].sort((a, b) => b.wins - a.wins || b.points - a.points)[0];
  return {
    tot,
    timeline,
    stints,
    milestones,
    averageFinish: finishCount ? finishSum / finishCount : null,
    averageQuali: qualiCount ? qualiSum / qualiCount : null,
    bestQuali,
    records: { bestPoints, bestWins },
  };
}
