import { describe, expect, it } from "vitest";
import { LIBRARY, buildTemplate } from "./index";
import { computeSeason, teamOf } from "../compute";
import { build2006 } from "../seed";

describe("1990–1996 season templates", () => {
  it("counts only the best eleven driver scores for 1990, but all constructor scores", () => {
    const season = build2006();
    season.points = { ...season.points, bestResults: 11, race: [9, 6, 4, 3, 2, 1] };
    season.races = season.races.slice(0, 12);
    const winner = season.races[0].results[0];
    season.races.forEach((race) => { race.results = [{ ...winner, pointsOverride: null }]; race.sprint = false; });
    const stats = computeSeason(season);
    expect(stats.drivers[winner.driverId].points).toBe(99);
    expect(stats.teamStandings[0].points).toBe(108);
  });
  for (const year of [1990, 1991, 1992, 1993, 1994, 1995, 1996]) {
    it(`builds a complete independent ${year} season`, () => {
      const template = LIBRARY.find((t) => t.year === year);
      if (!template) throw new Error(`Missing ${year}`);
      const a = buildTemplate(template, {}, {});
      const b = buildTemplate(template, {}, {});
      expect(a.season.races).toHaveLength(year === 1995 ? 17 : 16);
      expect(a.season.points.race).toEqual(year === 1990 ? [9, 6, 4, 3, 2, 1] : [10, 6, 4, 3, 2, 1]);
      expect(a.season.points.bestResults).toBe(year === 1990 ? 11 : undefined);
      expect(a.season.id).not.toBe(b.season.id);
      expect(a.season.races[0].id).not.toBe(b.season.races[0].id);
      const ids = new Set(a.season.entries.map((e) => e.driverId));
      expect(ids.size).toBe(a.season.entries.length);
      for (const transfer of a.season.transfers) {
        expect(ids.has(transfer.driverId)).toBe(true);
        if (transfer.toTeamId) expect(a.season.teamIds).toContain(transfer.toTeamId);
      }
      expect(a.season.races.every((r) => r.date.startsWith(`${year}-`) && r.country.length === 2)).toBe(true);
    });
  }
  it("moves Schumacher from Jordan to Benetton after his 1991 debut", () => {
    const template = LIBRARY.find((t) => t.year === 1991);
    if (!template) throw new Error("Missing 1991");
    const { season } = buildTemplate(template, {}, {});
    expect(teamOf(season, "michael-schumacher", 11)).toBe("jordan-1991");
    expect(teamOf(season, "michael-schumacher", 12)).toBe("benetton-1991");
  });
});
import { libraryItems as allItems } from "./index";
describe("other competitions", () => {
  it("keeps MotoGP 2006 and Formula E 2017 separate from F1 seasons", () => {
    const items = allItems();
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    const mgp = items.find((i) => i.key === "motogp2006")!;
    expect(mgp.races).toBe(17);
    expect(mgp.build({}, {}).season.points.race[0]).toBe(25);
    expect(items.find((i) => i.key === "formulae2017")!.races).toBe(12);
  });
});
