import { describe, expect, it } from "vitest";
import { build2006 } from "./seed";
import { roundMomentum } from "./momentum";

describe("round momentum", () => {
  it("only includes results through the selected round", () => {
    const season = build2006();
    const story = roundMomentum(season, 1);
    expect(story.after.completed).toBe(1);
    expect(story.scorer?.gained).toBe(10);
    expect(story.after.driverStandings[0]?.points).toBe(10);
    expect(story.mover).toBeUndefined();
    expect(season.races[1].results.length).toBeGreaterThan(0);
  });
  it("detects a new championship leader and a position gain", () => {
    const season = build2006();
    season.races = season.races.slice(0, 2);
    const a = season.races[0].results[0];
    const b = season.races[0].results[1];
    season.races[0].results = [a, b];
    season.races[1].results = [{ ...b, pointsOverride: 20 }, { ...a, pointsOverride: 0 }];
    const story = roundMomentum(season, 2);
    expect(story.newLeader).toBe(b.driverId);
    expect(story.mover).toEqual({ id: b.driverId, gained: 20, moved: 1 });
  });
});