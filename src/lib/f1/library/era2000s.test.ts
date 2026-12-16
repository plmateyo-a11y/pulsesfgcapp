import { describe, expect, it } from "vitest";
import { LIBRARY, buildTemplate, libraryItems } from "./index";
import { careerSeasonCopy, startCareer } from "../driverMode";
import { lineup, teamOf } from "../compute";
import { advanceSeason } from "../progression";
import type { Driver, Team } from "../types";

const get = (year: number) => LIBRARY.find((t) => t.year === year)!;

describe("2005, 2008 and 2009 seasons", () => {
  const cases: [number, number, string, string][] = [[2005, 19, "Fernando Alonso", "Renault"], [2008, 18, "Lewis Hamilton", "Ferrari"], [2009, 17, "Jenson Button", "Brawn GP"]];
  for (const [year, rounds, champion, constructor] of cases) {
    it(`builds a complete ${year} season`, () => {
      const t = get(year);
      expect(t).toBeTruthy();
      expect(t.champion).toBe(champion);
      expect(t.constructorChampion).toBe(constructor);
      const { season } = buildTemplate(t, {}, {});
      expect(season.races).toHaveLength(rounds);
      expect(season.points.race).toEqual([10, 8, 6, 5, 4, 3, 2, 1]);
      expect(season.races.every((r) => r.date.startsWith(`${year}-`) && r.country.length === 2)).toBe(true);
      const dates = season.races.map((r) => r.date);
      expect([...dates].sort()).toEqual(dates);
      const ids = season.entries.map((e) => e.driverId);
      expect(new Set(ids).size).toBe(ids.length);
      const numbers = t.teams.flatMap((x) => x[8].map((d) => d[2])).concat((t.extraDrivers ?? []).map((d) => d[2]));
      expect(new Set(numbers).size).toBe(numbers.length);
      season.transfers.forEach((x) => { expect(ids).toContain(x.driverId); if (x.toTeamId) expect(season.teamIds).toContain(x.toTeamId); });
      expect(season.races.every((r) => r.sprint === false)).toBe(true);
      expect(libraryItems().some((i) => i.year === year && !i.series)).toBe(true);
    });
  }

  it("2005: Alonso and Renault lead, McLaren is fast, and substitutes fill in for Montoya", () => {
    const { season } = buildTemplate(get(2005), {}, {});
    expect(teamOf(season, "fernando-alonso", 1)).toBe("renault");
    expect(teamOf(season, "kimi-raikkonen", 1)).toBe("mclaren");
    expect(teamOf(season, "pedro-de-la-rosa", 3)).toBe("mclaren");
    expect(teamOf(season, "alexander-wurz", 4)).toBe("mclaren");
    expect(teamOf(season, "juan-pablo-montoya", 5)).toBe("mclaren");
    expect(teamOf(season, "robert-doornbos", 13)).toBe("minardi");
    expect(season.ratings!.teams.renault.racePace).toBeGreaterThan(season.ratings!.teams.minardi.racePace + 15);
  });
  it("2008: Hamilton and Massa fight for the title, Vettel is at Toro Rosso, Super Aguri quit after Spain", () => {
    const { season } = buildTemplate(get(2008), {}, {});
    expect(season.races[season.races.length - 1].name).toBe("Brazil");
    expect(teamOf(season, "lewis-hamilton", 1)).toBe("mclaren");
    expect(teamOf(season, "felipe-massa", 18)).toBe("ferrari");
    expect(teamOf(season, "sebastian-vettel", 14)).toBe("tororosso");
    expect(lineup(season, 4)).toHaveLength(22);
    expect(lineup(season, 5)).toHaveLength(20);
    expect(season.teamIds).toContain("honda");
  });
  it("2009: Brawn GP is the class of the field, Ferrari uses stand-ins, Red Bull emerges", () => {
    const { season } = buildTemplate(get(2009), {}, {});
    const r = season.ratings!.teams;
    expect(r.brawn.racePace).toBeGreaterThan(r.redbull.racePace);
    expect(r.redbull.racePace).toBeGreaterThan(r.ferrari.racePace);
    expect(teamOf(season, "luca-badoer", 11)).toBe("ferrari");
    expect(teamOf(season, "giancarlo-fisichella", 13)).toBe("ferrari");
    expect(teamOf(season, "vitantonio-liuzzi", 13)).toBe("forceindia");
    expect(teamOf(season, "jaime-alguersuari", 10)).toBe("tororosso");
    expect(teamOf(season, "kamui-kobayashi", 16)).toBe("toyota");
  });
});

describe("uninterrupted historical career playthroughs", () => {
  it("plays 2007 → 2008 → 2009 → 2010 with the real calendar each year and the player in their seat", () => {
    let drivers: Record<string, Driver> = {}, teams: Record<string, Team> = {};
    const b = buildTemplate(get(2007), drivers, teams);
    b.drivers.forEach((d) => (drivers[d.id] = d)); b.teams.forEach((t) => (teams[t.id] = t));
    let s = careerSeasonCopy(b.season, "Career");
    startCareer(s, "lewis-hamilton", "mclaren", 5);
    for (const year of [2008, 2009, 2010]) {
      const out = advanceSeason({ season: s, teamId: "mclaren", drivers, teams, allSeasons: [s] });
      expect(out.mode).toBe("historical");
      expect(out.season.year).toBe(year);
      expect(out.season.races.map((r) => r.name)).toEqual(get(year).races.map((r) => r[0]));
      expect(teamOf(out.season, "lewis-hamilton", 1)).toBe("mclaren");
      out.newDrivers.forEach((d) => (drivers = { ...drivers, [d.id]: d })); out.newTeams.forEach((t) => (teams = { ...teams, [t.id]: t }));
      s = out.season;
    }
    expect(s.driverMode?.seasonNumber).toBe(4);
  });
  it("advances 2004 → 2005 with the real grid", () => {
    const b = buildTemplate(get(2004), {}, {});
    const s = careerSeasonCopy(b.season, "Career");
    startCareer(s, "fernando-alonso", "renault", 5);
    const drivers = Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams = Object.fromEntries(b.teams.map((t) => [t.id, t]));
    const out = advanceSeason({ season: s, teamId: "renault", drivers, teams, allSeasons: [s] });
    expect(out.mode).toBe("historical");
    expect(out.season.races).toHaveLength(19);
    expect(teamOf(out.season, "kimi-raikkonen", 1)).toBe("mclaren");
  });
});
