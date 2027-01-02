import { describe, expect, it } from "vitest";
import { build2006 } from "./seed";
import { careerSeasonCopy, contractOffers, decisionEffect, nextCareerSeason, nextRace, playWeekend, startCareer, train } from "./driverMode";
import { lineup } from "./compute";
import { driverR } from "./sim";

const setup = () => {
  const src = build2006();
  const s = careerSeasonCopy(src, "Career");
  const team = s.entries[0].teamId!;
  startCareer(s, "alo", team, 3);
  return { src, s, team };
};

describe("driver career mode", () => {
  it("never changes the original season", () => {
    const { src, s } = setup();
    const before = JSON.stringify(src);
    playWeekend(s, { prep: "train", qualifying: "attack", race: "attack" });
    expect(JSON.stringify(src)).toBe(before);
    expect(s.races.filter((r) => r.status === "completed")).toHaveLength(1);
  });
  it("places the player in the chosen team for every round", () => {
    const s = careerSeasonCopy(build2006(), "C");
    const other = s.entries.find((e) => e.driverId !== "alo" && e.teamId)!.teamId!;
    startCareer(s, "alo", other, 2);
    expect(lineup(s, 1).find((x) => x.driverId === "alo")?.teamId).toBe(other);
    expect(lineup(s, 1).filter((x) => x.teamId === other)).toHaveLength(2);
  });
  it("attacking raises pace and mistakes, conserving lowers mistakes", () => {
    const { s } = setup();
    const atk = decisionEffect({ prep: "train", qualifying: "attack", race: "attack" }, s.driverMode!);
    const safe = decisionEffect({ prep: "train", qualifying: "safe", race: "conserve" }, s.driverMode!);
    expect(atk.qualiPace).toBeGreaterThan(safe.qualiPace);
    expect(atk.mistakeRate).toBeGreaterThan(safe.mistakeRate);
  });
  it("weekend boosts are temporary; practice is gradual and limited per weekend", () => {
    const { s } = setup();
    const base = driverR(s, "alo").qualiPace;
    playWeekend(s, { prep: "train", qualifying: "attack", race: "balanced" });
    expect(driverR(s, "alo").qualiPace - base).toBeLessThan(0.2);
    const pts = s.driverMode!.developmentPoints;
    expect(train(s, "qualiPace")).toBe(true);
    expect(driverR(s, "alo").qualiPace - base).toBeLessThan(0.3);
    expect(train(s, "qualiPace")).toBe(false);
    expect(s.driverMode!.developmentPoints).toBe(pts);
  });
  it("finishing a season creates the next one with a new contract", () => {
    const { s } = setup();
    while (nextRace(s)) playWeekend(s, { prep: "rest", qualifying: "balanced", race: "balanced" });
    const offers = contractOffers(s, 100);
    const n = nextCareerSeason(s, offers[offers.length - 1]);
    expect(n.driverMode!.seasonNumber).toBe(2);
    expect(n.year).toBe(s.year + 1);
    expect(n.races.every((r) => r.results.length === 0)).toBe(true);
    expect(lineup(n, 1).find((x) => x.driverId === "alo")?.teamId).toBe(offers[offers.length - 1]);
  });
});
