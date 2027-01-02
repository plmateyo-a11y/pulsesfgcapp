import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { careerSeasonCopy, pendingRaces, playWeekend, seasonEndOffers, simulateAhead, startCareer, syncCareer } from "./driverMode";
import { aiSwap, applyContract, declineOffer, ensureContract, marketTick, negotiateOffer, offerTerms, seasonReview, signOffer, teamOrder } from "./careerMarket";
import { computeSeason, isRaceDone, lineup } from "./compute";
import { advanceSeason } from "./progression";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "./sim";
import type { ContractOffer, Season } from "./types";

function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
afterEach(() => vi.restoreAllMocks());
const decision = { qualifying: "balanced", race: "balanced", prep: "rest" } as const;

function career(driver = "oscar-piastri", team = "mclaren", seasons = 3) {
  const b = buildTemplate(T2024, {}, {});
  const s = careerSeasonCopy(b.season, "Career");
  startCareer(s, driver, team, seasons);
  return { s, drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) };
}
const simElsewhere = (s: Season, n: number) => s.races.filter((r) => r.status === "scheduled").slice(0, n).forEach((r) => simulateWeekend(s, r, defaultConditions(r), DEFAULT_SETTINGS));
const offer = (s: Season, teamId: string, over: Partial<ContractOffer> = {}): ContractOffer => ({ ...offerTerms(s, teamId), id: "o1", round: 1, expires: 9, ...over });
const grid = (s: Season, rounds: number) => Array.from({ length: rounds }, (_, i) => lineup(s, i + 1).map((x) => `${x.driverId}@${x.teamId}`).sort().join());

describe("career stays connected to every simulation", () => {
  it("applies races simulated on other screens exactly once", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(3));
    simElsewhere(s, 4);
    expect(pendingRaces(s)).toHaveLength(4);
    const points = s.driverMode!.developmentPoints;
    expect(syncCareer(s, seeded(4))).toBe(4);
    // One per neutral weekend, plus one for each top-ten finish: exactly one application per race.
    const topTens = s.races.slice(0, 4).filter((r) => { const i = r.results.findIndex((x) => x.driverId === "oscar-piastri"); return i >= 0 && i < 10 && r.results[i].status === "FIN"; }).length;
    expect(s.driverMode!.developmentPoints).toBe(points + 4 + topTens);
    expect(s.driverMode!.processed).toHaveLength(4);
    expect(s.driverMode!.log.filter((l) => /^.+: /.test(l) && !l.startsWith("R&D") && !l.startsWith("Season") && !l.startsWith("Team") && !l.startsWith("Press")).length).toBeGreaterThanOrEqual(4);
    expect(s.driverMode!.press).toBeTruthy(); // just one conference, for the latest race
    expect(s.driverMode!.log.some((l) => l.includes("skipped"))).toBe(false);
    const snapshot = JSON.stringify(s);
    expect(syncCareer(s, seeded(5))).toBe(0);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it("never double counts when weekends are played after simulating elsewhere", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(8));
    simElsewhere(s, 2);
    const rng = seeded(9);
    playWeekend(s, decision, DEFAULT_SETTINGS, rng);
    const done = s.races.filter(isRaceDone).map((r) => r.id);
    expect(done).toHaveLength(3);
    expect([...s.driverMode!.processed!].sort()).toEqual([...done].sort());
    expect(new Set(s.driverMode!.processed).size).toBe(3);
  });

  it("does not retroactively apply races to a career saved before this existed", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(2));
    simElsewhere(s, 5);
    delete s.driverMode!.processed; delete s.driverMode!.contract;
    const before = { rep: s.driverMode!.reputation, dev: s.driverMode!.developmentPoints };
    expect(syncCareer(s)).toBe(0);
    expect(s.driverMode!.reputation).toBe(before.rep);
    expect(s.driverMode!.developmentPoints).toBe(before.dev);
    expect(s.driverMode!.contract!.teamId).toBe("mclaren");
    expect(s.driverMode!.processed).toHaveLength(5);
  });

  it("simulates ahead with one call and stops at the end of the season", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(11));
    expect(simulateAhead(s, 3, decision, DEFAULT_SETTINGS, seeded(12))).toBe(3);
    const rest = s.races.filter((r) => r.status === "scheduled").length;
    expect(simulateAhead(s, 999, decision, DEFAULT_SETTINGS, seeded(13))).toBe(rest);
    expect(pendingRaces(s)).toEqual([]);
    expect(simulateAhead(s, 1, decision)).toBe(0);
    expect(s.driverMode!.log.some((l) => l.includes("skipped"))).toBe(false);
  });
});

describe("sim ahead looks after the driver", () => {
  it("rests instead of training a tired driver into the ground", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(61));
    simulateAhead(s, 12, { qualifying: "balanced", race: "balanced", prep: "train" }, DEFAULT_SETTINGS, seeded(62));
    expect(s.driverMode!.fitness).toBeGreaterThanOrEqual(50);
  });
});

describe("contracts and the transfer market", () => {
  it("starts with a contract and prices offers by team strength", () => {
    const { s } = career();
    const c = s.driverMode!;
    expect(c.contract).toMatchObject({ teamId: "mclaren", seasons: 2 });
    expect(c.contract!.target).toBeGreaterThanOrEqual(1);
    const order = teamOrder(s);
    const top = offerTerms(s, order[0]), bottom = offerTerms(s, order[order.length - 1]);
    expect(top.salary).toBeGreaterThan(bottom.salary);
    expect(top.target).toBeLessThan(bottom.target);
  });

  it("brings offers in during the season, but not before it is a third old", () => {
    const { s } = career();
    s.driverMode!.reputation = 95; s.driverMode!.marketValue = 90;
    vi.spyOn(Math, "random").mockImplementation(seeded(21));
    const rng = seeded(22);
    const third = Math.ceil(s.races.filter((r) => r.status !== "cancelled").length * 0.35);
    for (let i = 0; i < third - 1; i++) playWeekend(s, decision, DEFAULT_SETTINGS, rng);
    expect(s.driverMode!.offers ?? []).toHaveLength(0);
    let seen = 0;
    while (s.races.some((r) => r.status === "scheduled")) { playWeekend(s, decision, DEFAULT_SETTINGS, rng); seen = Math.max(seen, s.driverMode!.offers!.length); expect(s.driverMode!.offers!.length).toBeLessThanOrEqual(3); }
    expect(seen).toBeGreaterThan(0);
    expect(s.driverMode!.news!.some((n) => n.text.startsWith("OFFER:"))).toBe(true);
  });

  it("offers nothing new in the final season or once a deal is signed", () => {
    const { s } = career("oscar-piastri", "mclaren", 1);
    s.driverMode!.reputation = 95;
    vi.spyOn(Math, "random").mockImplementation(seeded(31));
    simElsewhere(s, 12);
    for (let r = 9; r <= 12; r++) marketTick(s, r, () => 0);
    expect(s.driverMode!.offers ?? []).toHaveLength(0);
    const two = career().s; two.driverMode!.reputation = 95; simElsewhere(two, 12);
    two.driverMode!.preSigned = offer(two, "ferrari");
    marketTick(two, 12, () => 0);
    expect(two.driverMode!.offers).toHaveLength(0);
  });

  it("signs, declines and negotiates", () => {
    const { s } = career();
    const c = s.driverMode!;
    c.offers = [offer(s, "ferrari"), offer(s, "redbull", { id: "o2" })];
    c.interest = { redbull: 40 };
    const salary = c.offers[0].salary;
    expect(negotiateOffer(s, "o1", () => 0)).toBe("improved");
    expect(c.offers[0].salary).toBeGreaterThan(salary);
    expect(negotiateOffer(s, "o1", () => 0)).toBeNull(); // one counter-offer only
    expect(declineOffer(s, "o2")).toBe(true);
    expect(c.interest!.redbull).toBe(25);
    const morale = c.teamMorale!;
    expect(signOffer(s, "o1")).toBe(true);
    expect(c.preSigned!.teamId).toBe("ferrari");
    expect(c.offers).toEqual([]);
    expect(c.teamMorale).toBeLessThan(morale);
    expect(signOffer(s, "o1")).toBe(false);
    const w = career().s; w.driverMode!.offers = [offer(w, "ferrari")];
    const rolls = [0.99, 0];
    expect(negotiateOffer(w, "o1", () => rolls.shift()!)).toBe("withdrawn");
    expect(w.driverMode!.offers).toEqual([]);
  });

  it("only lists the signed deal at season's end, and keeps a running contract on the table", () => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(41));
    simulateAhead(s, 99, decision, DEFAULT_SETTINGS, seeded(42));
    s.driverMode!.preSigned = offer(s, "ferrari");
    expect(seasonEndOffers(s).map((o) => o.teamId)).toEqual(["ferrari"]);
    s.driverMode!.preSigned = null; s.driverMode!.offers = [];
    s.driverMode!.contract = { teamId: "mclaren", seasons: 2, salary: 10, role: "n1", target: 1 };
    const list = seasonEndOffers(s);
    expect(list.find((o) => o.teamId === "mclaren")).toMatchObject({ underContract: true, salary: 10 });
    s.driverMode!.contract = { teamId: "mclaren", seasons: 1, salary: 10, role: "n1", target: 1 };
    s.driverMode!.reputation = 0; s.driverMode!.marketValue = 0;
    expect(seasonEndOffers(s).length).toBeGreaterThan(0); // never left without a seat
  });

  it("carries the whole deal into the next season: review, earnings, role and a clean slate", () => {
    const { s, drivers, teams } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(51));
    simulateAhead(s, 99, decision, DEFAULT_SETTINGS, seeded(52));
    const deal = offer(s, "ferrari", { salary: 33, seasons: 2, role: "n1", target: 4 });
    s.driverMode!.preSigned = deal;
    const old = s.driverMode!.contract!;
    const before = JSON.stringify(s);
    const out = advanceSeason({ season: s, teamId: "ferrari", drivers, teams, allSeasons: [s], rng: seeded(53) });
    applyContract(out.season, s, deal);
    expect(JSON.stringify(s)).toBe(before);
    const c = out.season.driverMode!;
    expect(lineup(out.season, 1).find((x) => x.driverId === "oscar-piastri")!.teamId).toBe("ferrari");
    expect(c.contract).toMatchObject({ teamId: "ferrari", salary: 33, seasons: 2, role: "n1", target: 4 });
    expect(c.status).toBe("n1");
    expect(c.earnings).toBe(old.salary);
    expect([c.offers, c.preSigned, c.processed, c.swapDone]).toEqual([[], null, [], false]);
    expect(c.news![0].text).toMatch(/Target (met|missed)/);
    expect(seasonReview(s).target).toBe(old.target);
    ensureContract(out.season);
    expect(c.contract!.salary).toBe(33);
  });
});

describe("AI seat swaps", () => {
  const midSeason = (seed: number) => {
    const { s } = career();
    vi.spyOn(Math, "random").mockImplementation(seeded(seed));
    simElsewhere(s, 10);
    vi.restoreAllMocks();
    return s;
  };
  it("swaps at most once, never the player, and never rewrites a race already run", () => {
    let swaps = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const s = midSeason(seed);
      const before = grid(s, 10), points = computeSeason(s).driverStandings.map((d) => d.points).join();
      const made = aiSwap(s, 10, () => 0);
      if (!made) continue;
      swaps++;
      expect(grid(s, 10)).toEqual(before);
      expect(computeSeason(s).driverStandings.map((d) => d.points).join()).toBe(points);
      const moves = s.transfers.filter((t) => t.note === "Mid-season seat swap");
      expect(moves).toHaveLength(2);
      expect(moves.every((t) => t.effectiveRound === 11 && t.driverId !== "oscar-piastri")).toBe(true);
      const now = lineup(s, 11);
      expect(now).toHaveLength(lineup(s, 10).length);
      expect(new Set(now.map((x) => x.driverId)).size).toBe(now.length);
      expect(aiSwap(s, 10, () => 0)).toBe(false);
    }
    expect(swaps).toBeGreaterThan(0);
  });
  it("refuses when later races have already been simulated", () => {
    const s = midSeason(3);
    expect(aiSwap(s, 8, () => 0)).toBe(false);
    expect(s.transfers.filter((t) => t.note === "Mid-season seat swap")).toHaveLength(0);
  });
});
