import { useMemo } from "react";
import { computeSeason } from "./compute";
import { useSeason, useStudio } from "./store";
import type { Race, Season } from "./types";

export function useSeasonData(seasonId: string) {
  const season = useSeason(seasonId);
  const drivers = useStudio((s) => s.drivers);
  const teams = useStudio((s) => s.teams);
  const updateSeason = useStudio((s) => s.updateSeason);
  const stats = useMemo(() => (season ? computeSeason(season) : null), [season]);
  const update = (mut: (s: Season) => void) => updateSeason(seasonId, mut);
  const updateRace = (raceId: string, mut: (r: Race, s: Season) => void) =>
    updateSeason(seasonId, (s) => {
      const r = s.races.find((x) => x.id === raceId);
      if (r) mut(r, s);
    });
  return { season, stats, drivers, teams, update, updateRace };
}
