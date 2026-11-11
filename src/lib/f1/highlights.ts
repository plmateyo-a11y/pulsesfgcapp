import { isRaceDone } from "./compute";
import type { Race } from "./types";

/** Finishers only; cancelled races never produce race highlights. */
export function raceHighlights(race: Race) {
  if (!isRaceDone(race)) return { podium: [], mover: undefined };
  const finishers = race.results.flatMap((result, index) => result.status === "FIN"
    ? [{ driverId: result.driverId, position: index + 1, gained: result.grid == null ? 0 : result.grid - index - 1 }]
    : []);
  return {
    podium: finishers.filter((r) => r.position <= 3),
    mover: [...finishers].filter((r) => r.gained > 0).sort((a, b) => b.gained - a.gained || a.position - b.position)[0],
  };
}