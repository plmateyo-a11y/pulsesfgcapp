import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend, type RaceReplay } from "./sim";
import { buildCommentary, lapTime, stintsUpTo, towerAt } from "./replay";

function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
afterEach(() => vi.restoreAllMocks());

function race(seed: number, i = 0, settings = DEFAULT_SETTINGS) {
  const season = buildTemplate(T2024, {}, {}).season;
  vi.spyOn(Math, "random").mockImplementation(seeded(seed));
  const r = season.races[i % season.races.length];
  const out = simulateWeekend(season, r, defaultConditions(r), settings)!;
  return { season, replay: out.r!.replay, results: out.r!.results };
}
const name = (id: string) => id.split("-").pop() ?? id;

describe("race replay", () => {
  it("records a frame per lap plus the grid, with every car in each frame", () => {
    const { replay, results } = race(11);
    expect(replay.frames).toHaveLength(replay.laps + 1);
    replay.frames.forEach((f, i) => { expect(f.lap).toBe(i); expect(f.cars).toHaveLength(results.length); });
    expect(replay.frames[0].cars.map((c) => c.id)).toEqual([...results].sort((a, b) => (a.grid ?? 0) - (b.grid ?? 0)).map((r) => r.driverId));
  });

  it("matches the final classification and never lets a car's clock run backwards", () => {
    const { replay, results } = race(12);
    const last = replay.frames[replay.laps];
    expect(last.cars.filter((c) => !c.out).map((c) => c.id)).toEqual(results.filter((r) => r.status === "FIN").map((r) => r.driverId));
    for (let k = 1; k <= replay.laps; k++) replay.frames[k].cars.forEach((c, i) => {
      const prev = replay.frames[k - 1].cars.find((x) => x.id === c.id)!;
      expect(c.elapsed).toBeGreaterThanOrEqual(prev.elapsed - 1e-9);
      if (i > 0 && !c.out && !replay.frames[k].cars[i - 1].out) expect(c.elapsed).toBeGreaterThanOrEqual(replay.frames[k].cars[i - 1].elapsed - 1e-9);
    });
  });

  it("does not change race outcomes: replay recording consumes no randomness", () => {
    const a = race(13), b = race(13);
    expect(a.results).toEqual(b.results);
  });

  it("records starting tyres and pit stops that agree with the results", () => {
    const { replay, results } = race(14);
    results.forEach((r) => expect(["soft", "medium", "hard"]).toContain(r.startTyre));
    results.forEach((r) => expect(replay.events.filter((e) => e.type === "pit" && e.id === r.driverId).length).toBe(r.pits ?? 0));
    results.filter((r) => r.status === "DNF").forEach((r) => expect(replay.events.some((e) => e.type === "retire" && e.id === r.driverId)).toBe(true));
  });
});

describe("timing tower", () => {
  it("orders cars, shows places gained since the grid and intervals to the car ahead", () => {
    const { replay } = race(21);
    const mid = Math.floor(replay.laps / 2);
    const rows = towerAt(replay, mid);
    const running = rows.filter((r) => !r.out);
    expect(running.map((r) => r.pos)).toEqual(running.map((_, i) => i + 1));
    expect(running[0].gap).toBeNull(); expect(running[0].interval).toBeNull();
    running.slice(1).forEach((r, i) => { expect(r.gap!).toBeGreaterThanOrEqual(0); expect(r.interval!).toBeGreaterThanOrEqual(0); expect(r.gap!).toBeGreaterThanOrEqual(running[i].gap ?? 0); });
    expect(rows.reduce((s, r) => s + (r.out ? 0 : r.sinceGrid), 0)).toBeLessThanOrEqual(0 + rows.filter((r) => r.out).length * replay.frames[0].cars.length);
    const grid = towerAt(replay, 0);
    expect(grid.every((r) => r.sinceGrid === 0 && r.stops === 0)).toBe(true);
    const end = towerAt(replay, replay.laps);
    expect(end.reduce((n, r) => n + r.stops, 0)).toBe(replay.events.filter((e) => e.type === "pit").length);
  });

  it("clamps out-of-range laps and formats lap times", () => {
    const { replay } = race(22);
    expect(towerAt(replay, -5)).toEqual(towerAt(replay, 0));
    expect(towerAt(replay, 999)).toEqual(towerAt(replay, replay.laps));
    expect(lapTime(92.4)).toBe("1:32.400");
    expect(lapTime(65.04)).toBe("1:05.040");
  });
});

describe("pit strategy stints", () => {
  it("builds contiguous stints that cover the race and split exactly at pit stops", () => {
    const { replay } = race(31);
    const all = stintsUpTo(replay);
    all.forEach((d) => {
      d.stints.forEach((s, i) => { expect(s.to).toBeGreaterThanOrEqual(s.from); if (i > 0) expect(s.from).toBe(d.stints[i - 1].to); });
      expect(d.stints.length).toBe(d.pitLaps.length + 1);
      if (!d.outLap) expect(d.stints[d.stints.length - 1].to).toBe(replay.laps);
      else expect(d.stints[d.stints.length - 1].to).toBe(d.outLap - 1);
    });
    expect(all.reduce((n, d) => n + d.pitLaps.length, 0)).toBe(replay.events.filter((e) => e.type === "pit").length);
    const half = stintsUpTo(replay, 5);
    expect(half.every((d) => d.stints[d.stints.length - 1].to <= 5)).toBe(true);
  });
});

describe("live commentary", () => {
  const sample = () => {
    const lines: ReturnType<typeof buildCommentary>[] = [];
    const replays: RaceReplay[] = [];
    for (let seed = 1; seed <= 25; seed++) { const { replay } = race(seed * 17, seed); replays.push(replay); lines.push(buildCommentary(replay, name)); }
    return { lines, replays };
  };
  it("opens with the start, closes with the chequered flag and stays in lap order", () => {
    const { lines, replays } = sample();
    lines.forEach((l, i) => {
      expect(l[0].kind).toBe("start");
      expect(l[l.length - 1].kind).toBe("finish");
      l.forEach((x, k) => { expect(x.lap).toBeGreaterThanOrEqual(1); expect(x.lap).toBeLessThanOrEqual(replays[i].laps); if (k) expect(x.lap).toBeGreaterThanOrEqual(l[k - 1].lap); });
    });
  });
  it("covers safety cars, passes, undercuts, stops, retirements and fastest laps across races", () => {
    const text = sample().lines.flat().map((l) => l.text).join("\n");
    for (const re of [/Safety Car deployed/, /passes /, /undercuts /, /pits for (Softs|Mediums|Hards)/, /is out — /, /sets the fastest lap — \d:\d\d\.\d{3}/, /takes the lead/, /closes to/]) expect(text).toMatch(re);
  });
  it("attributes a safety car to a driver error when one happened on the same or previous lap", () => {
    const { lines, replays } = sample();
    const caused = lines.flatMap((l, i) => l.filter((x) => x.kind === "sc" && x.text.includes(" at Turn ")).map((x) => ({ x, i })));
    caused.forEach(({ x, i }) => expect(replays[i].events.some((e) => e.type === "retire" && e.driverError && e.lap >= x.lap - 1 && e.lap <= x.lap)).toBe(true));
  });
});
