import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { computeSeason } from "./compute";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "./sim";
import { DEFAULT_GRAPHIC } from "./seed";
import { championshipDuel, startingGrid, weekendRecap } from "./broadcast";
import { ChampionshipDuelCard, StartingGridCard, WeekendRecapCard } from "@/components/f1/BroadcastCards";

function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
afterEach(() => vi.restoreAllMocks());

function played(rounds = 8) {
  const b = buildTemplate(T2024, {}, {});
  const season = b.season;
  vi.spyOn(Math, "random").mockImplementation(seeded(99));
  season.races.slice(0, rounds).forEach((r) => simulateWeekend(season, r, defaultConditions(r), DEFAULT_SETTINGS));
  vi.restoreAllMocks();
  return { season, drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) };
}

describe("broadcast data", () => {
  it("builds a starting grid with team, number, starting tyre and qualifying time", () => {
    const { season } = played();
    const race = season.races[3];
    const g = startingGrid(season, race);
    expect(g).toHaveLength(race.results.length);
    expect(g.map((x) => x.pos)).toEqual(g.map((_, i) => i + 1));
    expect(g[0].driverId).toBe(race.quali[0].driverId);
    g.forEach((x) => { expect(x.teamId).toBeTruthy(); expect(["soft", "medium", "hard"]).toContain(x.tyre); expect(x.time).toMatch(/^\d:\d\d\.\d{3}$/); });
    expect(startingGrid(season, season.races[20])).toEqual([]);
  });

  it("builds a championship duel with consistent totals and a cumulative trajectory", () => {
    const { season } = played();
    const stats = computeSeason(season);
    const d = championshipDuel(season, stats)!;
    expect(d.a.driverId).toBe(stats.driverStandings[0].id);
    expect(d.b.driverId).toBe(stats.driverStandings[1].id);
    expect(d.gap).toBe(d.a.points - d.b.points);
    expect(d.rounds).toHaveLength(8);
    [d.a, d.b].forEach((x) => {
      expect(x.trajectory).toHaveLength(8);
      expect(x.trajectory[7]).toBe(x.points);
      x.trajectory.forEach((v, i) => { if (i) expect(v).toBeGreaterThanOrEqual(x.trajectory[i - 1]); });
    });
    expect(championshipDuel(season, stats, d.a.driverId, d.a.driverId)).toBeNull();
    const swapped = championshipDuel(season, stats, d.b.driverId, d.a.driverId)!;
    expect(swapped.gap).toBe(-d.gap);
  });

  it("builds a weekend recap with pole, podium, fastest lap and biggest mover", () => {
    const { season } = played();
    const race = season.races[2];
    const r = weekendRecap(season, race)!;
    expect(r.podium.map((p) => p.driverId)).toEqual(race.results.slice(0, 3).map((x) => x.driverId));
    expect(r.pole?.driverId).toBe(race.quali[0].driverId);
    expect(r.pole?.time).toBe(race.quali[0].q3 || race.quali[0].q2 || race.quali[0].q1);
    const fl = race.results.find((x) => x.fastestLap);
    expect(r.fastest?.driverId).toBe(fl?.driverId);
    expect(r.fastest?.time).toMatch(/^\d:\d\d\.\d{3}$/);
    if (r.mover) { expect(r.mover.gained).toBe(r.mover.from - r.mover.to); expect(r.mover.gained).toBeGreaterThan(0); }
    expect(weekendRecap(season, season.races[15])).toBeNull();
  });
});

describe("broadcast cards", () => {
  const s = { ...DEFAULT_GRAPHIC, bg: "#15151e", shape: "#1f1f2b" };
  it("render as self-contained SVG with the expected content", () => {
    const { season, drivers, teams } = played(10);
    const stats = computeSeason(season);
    const common = { s, year: season.year, drivers, teams };
    const race = season.races[4];
    const grid = renderToStaticMarkup(<StartingGridCard {...common} title="Starting grid" subtitle={race.name} slots={startingGrid(season, race)} cars={20} />);
    const duel = renderToStaticMarkup(<ChampionshipDuelCard {...common} title="Championship duel" subtitle="duel" duel={championshipDuel(season, stats)!} />);
    const recap = renderToStaticMarkup(<WeekendRecapCard {...common} title={race.name} subtitle="recap" recap={weekendRecap(season, race)!} />);
    for (const svg of [grid, duel, recap]) { expect(svg.startsWith("<svg")).toBe(true); expect(svg).toContain(`viewBox="0 0 ${s.width} ${s.height}"`); expect(svg).not.toContain("NaN"); expect(svg).not.toContain("undefined"); }
    const top = stats.driverStandings[0].id;
    expect(duel).toContain(drivers[top].name.split(" ").pop()!.toUpperCase());
    expect(duel).toContain("POINTS TRAJECTORY");
    expect(grid.match(/<path d="M3 28/g)).toHaveLength(20);
    expect(recap).toContain("POLE POSITION"); expect(recap).toContain("FASTEST LAP"); expect(recap).toContain("BIGGEST MOVER");
    if (process.env.CARD_OUT) {
      mkdirSync(process.env.CARD_OUT, { recursive: true });
      writeFileSync(`${process.env.CARD_OUT}/grid.svg`, grid); writeFileSync(`${process.env.CARD_OUT}/duel.svg`, duel); writeFileSync(`${process.env.CARD_OUT}/recap.svg`, recap);
    }
  });
  it("limits the grid to the requested number of cars", () => {
    const { season, drivers, teams } = played(5);
    const slots = startingGrid(season, season.races[1]);
    const svg = renderToStaticMarkup(<StartingGridCard s={s} year={2024} drivers={drivers} teams={teams} title="t" subtitle="s" slots={slots} cars={10} />);
    expect(svg.match(/<path d="M3 28/g)).toHaveLength(10);
  });
});
