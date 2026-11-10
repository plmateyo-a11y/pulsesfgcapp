import { computeSeason, isRaceDone } from "./compute";
import type { Season } from "./types";

/** A round's championship story, computed rather than persisted. */
export function roundMomentum(season: Season, round: number) {
  const at = (through: number) => {
    const copy = structuredClone(season);
    copy.races.forEach((race, i) => {
      if (i >= through) { race.results = []; race.sprintResults = []; race.quali = []; }
    });
    return computeSeason(copy);
  };
  const after = at(round);
  const before = at(round - 1);
  const earlier = season.races.slice(0, round - 1).some(isRaceDone);
  const changes = after.driverStandings.map((d, i) => {
    const old = before.driverStandings.findIndex((x) => x.id === d.id);
    return { id: d.id, gained: d.points - (before.drivers[d.id]?.points ?? 0), moved: earlier && old >= 0 ? old - i : 0 };
  });
  const scorer = [...changes].sort((a, b) => b.gained - a.gained)[0];
  const mover = [...changes].filter((x) => x.moved > 0).sort((a, b) => b.moved - a.moved)[0];
  const previousLeader = earlier ? before.driverStandings[0]?.id : undefined;
  const leader = after.driverStandings[0]?.id;
  return { after, scorer, mover, newLeader: previousLeader && leader !== previousLeader ? leader : undefined };
}