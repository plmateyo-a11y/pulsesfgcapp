import { describe, expect, it } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { computeSeason } from "./compute";
import { computeTitleMath } from "./titleMath";

describe("titleMath", () => {
  it("detects championship fight at the start of the season", () => {
    const { season } = buildTemplate(T2024, {}, {});
    const stats = computeSeason(season);
    const math = computeTitleMath(season, stats);

    expect(math.remainingRaces).toBe(season.races.length);
    expect(math.maxDriverPtsRemaining).toBeGreaterThan(500);
    expect(math.driverChampion).toBeNull();
    expect(math.driverContenders.length).toBeGreaterThan(10);
  });

  it("calculates eliminated drivers when gap exceeds maximum possible points", () => {
    const { season } = buildTemplate(T2024, {}, {});
    season.races.forEach((r, i) => {
      if (i < 20) {
        r.results = [
          { driverId: "ver", grid: 1, laps: 50, time: "1:20:00", status: "FIN", fastestLap: false, pointsOverride: null, lapsLed: 0 },
          { driverId: "nor", grid: 2, laps: 50, time: "+5.0s", status: "FIN", fastestLap: false, pointsOverride: null, lapsLed: 0 },
        ];
      }
    });

    const stats = computeSeason(season);
    const math = computeTitleMath(season, stats);

    expect(math.remainingRaces).toBe(4);
    expect(math.driverChampion).toBe("ver");
    expect(math.driverEliminated.length).toBeGreaterThan(0);
  });
});
