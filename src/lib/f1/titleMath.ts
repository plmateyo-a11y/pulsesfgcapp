import type { PointsSystem, Season } from "./types";
import type { SeasonStats } from "./compute";

export interface ContenderStatus {
  id: string;
  points: number;
  gap: number;
  status: "crowned" | "contender" | "eliminated";
  maxPossiblePoints: number;
}

export interface TitleMath {
  remainingRaces: number;
  remainingSprints: number;
  maxDriverPtsPerRace: number;
  maxDriverPtsRemaining: number;
  maxTeamPtsPerRace: number;
  maxTeamPtsRemaining: number;
  driverChampion: string | null;
  teamChampion: string | null;
  driverContenders: ContenderStatus[];
  driverEliminated: ContenderStatus[];
  teamContenders: ContenderStatus[];
  teamEliminated: ContenderStatus[];
  driverClinchNext: string | null;
  teamClinchNext: string | null;
}

export function maxDriverPointsForRound(p: PointsSystem, hasSprint = false): number {
  return (p.race[0] ?? 0) + (p.fastestLap ?? 0) + (p.pole ?? 0) + (hasSprint ? (p.sprint[0] ?? 0) : 0);
}

export function maxTeamPointsForRound(p: PointsSystem, hasSprint = false): number {
  const raceMax = (p.race[0] ?? 0) + (p.race[1] ?? 0) + (p.fastestLap ?? 0) + (p.pole ?? 0);
  const sprintMax = hasSprint ? (p.sprint[0] ?? 0) + (p.sprint[1] ?? 0) : 0;
  return raceMax + sprintMax;
}

export function computeTitleMath(season: Season, stats: SeasonStats): TitleMath {
  const p = season.points;
  const uncompleted = season.races.filter((r) => r.status !== "cancelled" && r.results.length === 0);
  const remainingRaces = uncompleted.length;
  const remainingSprints = uncompleted.filter((r) => r.hasSprint && r.sprintResults.length === 0).length;

  const maxDriverPtsPerRace = (p.race[0] ?? 0) + (p.fastestLap ?? 0) + (p.pole ?? 0);
  const maxDriverPtsRemaining = uncompleted.reduce((sum, r) => sum + maxDriverPointsForRound(p, r.hasSprint), 0);

  const maxTeamPtsPerRace = (p.race[0] ?? 0) + (p.race[1] ?? 0) + (p.fastestLap ?? 0) + (p.pole ?? 0);
  const maxTeamPtsRemaining = uncompleted.reduce((sum, r) => sum + maxTeamPointsForRound(p, r.hasSprint), 0);

  // Drivers Math
  const dLeader = stats.driverStandings[0];
  const dP2 = stats.driverStandings[1];
  const dLeaderPts = dLeader?.points ?? 0;
  let driverChampion: string | null = null;

  if (dLeader) {
    if (remainingRaces === 0) {
      driverChampion = dLeader.id;
    } else if (dP2 && dLeaderPts - dP2.points > maxDriverPtsRemaining) {
      driverChampion = dLeader.id;
    }
  }

  const driverContenders: ContenderStatus[] = [];
  const driverEliminated: ContenderStatus[] = [];

  stats.driverStandings.forEach((d, idx) => {
    const gap = dLeaderPts - d.points;
    const maxPossible = d.points + maxDriverPtsRemaining;
    const isCrowned = driverChampion === d.id;
    const isElim = !isCrowned && (remainingRaces === 0 ? idx > 0 : gap > maxDriverPtsRemaining);

    const item: ContenderStatus = {
      id: d.id,
      points: d.points,
      gap,
      status: isCrowned ? "crowned" : isElim ? "eliminated" : "contender",
      maxPossiblePoints: maxPossible,
    };

    if (isElim) driverEliminated.push(item);
    else driverContenders.push(item);
  });

  // Next round clinch scenarios
  let driverClinchNext: string | null = null;
  if (!driverChampion && remainingRaces > 1 && dLeader && dP2) {
    const nextRound = uncompleted[0];
    const ptsRemainingAfterNext = maxDriverPtsRemaining - maxDriverPointsForRound(p, nextRound.hasSprint);
    const currLead = dLeaderPts - dP2.points;
    if (dLeaderPts + maxDriverPointsForRound(p, nextRound.hasSprint) - dP2.points > ptsRemainingAfterNext) {
      const requiredLead = ptsRemainingAfterNext + 1;
      const ptsToGain = requiredLead - currLead;
      driverClinchNext = ptsToGain <= 0 
        ? `Can clinch at ${nextRound.name} by finishing ahead of P2.`
        : `Can clinch at ${nextRound.name} if outscoring P2 by at least ${ptsToGain} pts.`;
    }
  }

  // Constructors Math
  const tLeader = stats.teamStandings[0];
  const tP2 = stats.teamStandings[1];
  const tLeaderPts = tLeader?.points ?? 0;
  let teamChampion: string | null = null;

  if (tLeader) {
    if (remainingRaces === 0) {
      teamChampion = tLeader.id;
    } else if (tP2 && tLeaderPts - tP2.points > maxTeamPtsRemaining) {
      teamChampion = tLeader.id;
    }
  }

  const teamContenders: ContenderStatus[] = [];
  const teamEliminated: ContenderStatus[] = [];

  stats.teamStandings.forEach((t, idx) => {
    const gap = tLeaderPts - t.points;
    const maxPossible = t.points + maxTeamPtsRemaining;
    const isCrowned = teamChampion === t.id;
    const isElim = !isCrowned && (remainingRaces === 0 ? idx > 0 : gap > maxTeamPtsRemaining);

    const item: ContenderStatus = {
      id: t.id,
      points: t.points,
      gap,
      status: isCrowned ? "crowned" : isElim ? "eliminated" : "contender",
      maxPossiblePoints: maxPossible,
    };

    if (isElim) teamEliminated.push(item);
    else teamContenders.push(item);
  });

  let teamClinchNext: string | null = null;
  if (!teamChampion && remainingRaces > 1 && tLeader && tP2) {
    const nextRound = uncompleted[0];
    const ptsAfter = maxTeamPtsRemaining - maxTeamPointsForRound(p, nextRound.hasSprint);
    const currLead = tLeaderPts - tP2.points;
    if (tLeaderPts + maxTeamPointsForRound(p, nextRound.hasSprint) - tP2.points > ptsAfter) {
      const ptsToGain = ptsAfter + 1 - currLead;
      teamClinchNext = ptsToGain <= 0
        ? `Can clinch at ${nextRound.name} by finishing ahead of P2.`
        : `Can clinch at ${nextRound.name} if outscoring P2 by at least ${ptsToGain} pts.`;
    }
  }

  return {
    remainingRaces,
    remainingSprints,
    maxDriverPtsPerRace,
    maxDriverPtsRemaining,
    maxTeamPtsPerRace,
    maxTeamPtsRemaining,
    driverChampion,
    teamChampion,
    driverContenders,
    driverEliminated,
    teamContenders,
    teamEliminated,
    driverClinchNext,
    teamClinchNext,
  };
}
