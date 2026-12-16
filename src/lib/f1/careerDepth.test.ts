import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "./library";
import { T2024 } from "./library/data-modern";
import { careerSeasonCopy, contractOffers, nextCareerSeason, playWeekend, startCareer } from "./driverMode";
import { computeSeason } from "./compute";
import { DEFAULT_SETTINGS, teamAt } from "./sim";
import {
  PRESS_QUESTIONS, RD_COST, RD_STAGGER, STATUS_LABEL, answerPress, applyPress, deliverPackage, ensureDepth, headToHead, pickQuestion, salaryM, statusFrom, tokensFor, VOTE_WEIGHT,
  type HeadToHead,
} from "./careerDepth";
import type { DriverCareer, PressContext, Season } from "./types";

function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
afterEach(() => vi.restoreAllMocks());
const decision = { qualifying: "balanced", race: "balanced", prep: "rest" } as const;

function career(playerId = "oscar-piastri", team = "mclaren") {
  const b = buildTemplate(T2024, {}, {});
  const s = careerSeasonCopy(b.season, "Career");
  startCareer(s, playerId, team, 3, undefined);
  return s;
}
function play(s: Season, n: number, seed = 5) {
  vi.spyOn(Math, "random").mockImplementation(seeded(seed));
  const rng = seeded(seed + 1);
  for (let i = 0; i < n; i++) playWeekend(s, decision, DEFAULT_SETTINGS, rng);
  vi.restoreAllMocks();
}
const h2h = (p: Partial<HeadToHead>): HeadToHead => ({ mateId: "m", rounds: 5, raceWins: 0, raceLosses: 0, qualiWins: 0, qualiLosses: 0, points: 0, matePoints: 0, score: 0, ...p });

describe("teammate head-to-head and team status", () => {
  it("counts quali and race duels against the teammate, with DNFs losing to finishers", () => {
    const s = career("lando-norris");
    const cars = ["lando-norris", "oscar-piastri"];
    const set = (i: number, order: string[], dnf?: string) => {
      const r = s.races[i]; r.status = "completed";
      r.quali = order.map((driverId) => ({ driverId, q1: "1:30.000", q2: "", q3: "", penalty: 0 }));
      r.results = order.map((driverId, k) => ({ driverId, grid: k + 1, time: "", status: driverId === dnf ? "DNF" : "FIN", fastestLap: false, pointsOverride: null, laps: 57, lapsLed: 0 }));
    };
    set(0, cars); set(1, cars); set(2, [...cars].reverse()); set(3, cars, "oscar-piastri");
    const h = headToHead(s, "lando-norris");
    expect(h.mateId).toBe("oscar-piastri");
    expect(h.rounds).toBe(4);
    expect(h.raceWins).toBe(3); expect(h.raceLosses).toBe(1);
    expect(h.qualiWins).toBe(3); expect(h.qualiLosses).toBe(1);
    expect(h.score).toBeGreaterThan(0.2);
    const mate = headToHead(s, "oscar-piastri");
    expect(mate.score).toBeCloseTo(-h.score, 5);
  });

  it("promotes to No. 1 above +0.2, demotes below −0.2 and holds in between with hysteresis", () => {
    expect(statusFrom(h2h({ score: 0.3 }))).toBe("n1");
    expect(statusFrom(h2h({ score: -0.3 }))).toBe("n2");
    expect(statusFrom(h2h({ score: 0.1 }), "equal")).toBe("equal");
    expect(statusFrom(h2h({ score: 0.1 }), "n1")).toBe("n1");
    expect(statusFrom(h2h({ score: 0.02 }), "n1")).toBe("equal");
    expect(statusFrom(h2h({ score: -0.1 }), "n2")).toBe("n2");
    expect(statusFrom(h2h({ rounds: 2, score: 0.9 }), "equal")).toBe("equal");
    expect(statusFrom(h2h({ score: 0.15 }), "equal", 0.1)).toBe("n1");
    expect(Object.keys(STATUS_LABEL)).toEqual(["n1", "equal", "n2"]);
  });
});

describe("press conferences", () => {
  const ctx = (o: Partial<PressContext> = {}): PressContext => ({ round: 3, raceName: "Australia", pos: 6, grid: 8, won: false, podium: false, dnf: false, error: false, beatMate: false, mateGap: null, status: "equal", ...o });
  it("asks a fitting question for each kind of weekend", () => {
    const never = () => 0.99;
    expect(pickQuestion(ctx({ pos: 1, won: true, podium: true }), never).id).toBe("victory");
    expect(pickQuestion(ctx({ pos: null, dnf: true, error: true }), never).id).toBe("own-error");
    expect(pickQuestion(ctx({ pos: null, dnf: true }), never).id).toBe("car-failure");
    expect(pickQuestion(ctx({ pos: 3, podium: true }), never).id).toBe("podium");
    expect(pickQuestion(ctx({ pos: 8, beatMate: false, mateGap: 3 }), never).id).toBe("behind-mate");
    expect(pickQuestion(ctx({ pos: 8, beatMate: true, mateGap: 2 }), () => 0.5).id).toBe("ahead-of-mate");
    expect(pickQuestion(ctx({ pos: 14 }), never).id).toBe("midfield");
    expect(pickQuestion(ctx({ pos: 7 }), never).id).toBe("strategy");
    expect(pickQuestion(ctx({ pos: 7 }), () => 0.05).id).toBe("rd-direction");
  });
  it("gives every question three distinct answers, and rebels trade team morale for market interest", () => {
    Object.values(PRESS_QUESTIONS).filter((q) => q.id !== "rd-direction").forEach((q) => {
      expect(q.answers).toHaveLength(3);
      expect(new Set(q.answers.map((a) => a.id)).size).toBe(3);
      expect(q.prompt(ctx())).toBeTruthy();
      const team = q.answers.find((a) => a.style === "team")!, rebel = q.answers.find((a) => a.style === "rebel")!;
      expect(team.effects.teamMorale).toBeGreaterThan(rebel.effects.teamMorale);
      expect(rebel.effects.interestTop).toBeGreaterThan(team.effects.interestTop);
      q.answers.forEach((a) => Object.values(a.effects).forEach((v) => { if (typeof v === "number") expect(Math.abs(v)).toBeLessThanOrEqual(16); }));
    });
  });
  it("applies an answer to morale, market value, rival interest and your image, then clears the question", () => {
    const s = career();
    const c = s.driverMode! as DriverCareer;
    ensureDepth(c);
    c.press = { questionId: "midfield", ctx: ctx({ pos: 14 }) };
    const before = { tm: c.teamMorale!, mv: c.marketValue! };
    const q = PRESS_QUESTIONS.midfield;
    expect(applyPress(c, q, "midfield-rebel", { top: ["ferrari", "redbull"], all: ["ferrari", "redbull", "haas"] })).toBe(true);
    expect(c.teamMorale).toBeLessThan(before.tm);
    expect(c.marketValue).toBeGreaterThan(before.mv);
    expect(c.interest!.ferrari).toBe(22); expect(c.interest!.haas).toBe(6);
    expect(c.politics).toBeLessThan(0);
    expect(c.press).toBeNull();
    expect(c.log[0]).toContain("Fiery rebel");
    expect(applyPress(c, q, "nope", { top: [], all: [] })).toBe(false);
  });
  it("lets a technical answer steer the R&D focus", () => {
    const s = career();
    ensureDepth(s.driverMode!);
    s.driverMode!.press = { questionId: "rd-direction", ctx: ctx() };
    expect(answerPress(s, "rd-engine")).toBe(true);
    expect(s.driverMode!.rd!.focus).toBe("engine");
  });
});

describe("rival market", () => {
  it("lets interest and market value open doors that reputation alone would not", () => {
    const s = career("oscar-piastri", "haas");
    play(s, 4);
    const top = computeSeason(s).teamStandings[0].id;
    expect(contractOffers(s, 60)).not.toContain(top);
    expect(contractOffers(s, 60, { [top]: 100 })).toContain(top);
    expect(contractOffers(s, 20, {}, 100).length).toBeGreaterThanOrEqual(contractOffers(s, 20, {}, 0).length);
    expect(contractOffers(s, 100)).toContain(top);
    expect(salaryM(100)).toBeGreaterThan(salaryM(50)); expect(salaryM(0)).toBeGreaterThanOrEqual(1);
  });
});

describe("R&D programme", () => {
  it("rewards good results and a happy garage with more tokens", () => {
    expect(tokensFor(1, 60)).toBeGreaterThan(tokensFor(5, 60));
    expect(tokensFor(5, 60)).toBeGreaterThan(tokensFor(15, 60));
    expect(tokensFor(null, 60)).toBeLessThan(tokensFor(15, 60));
    expect(tokensFor(3, 100)).toBeGreaterThan(tokensFor(3, 20));
    expect(VOTE_WEIGHT.n1).toBeGreaterThan(VOTE_WEIGHT.equal); expect(VOTE_WEIGHT.equal).toBeGreaterThan(VOTE_WEIGHT.n2);
  });

  it("gives the No. 1 driver a new part first and the teammate after the stagger", () => {
    const base = career("lando-norris");
    const ratingsBase = (s: Season, d: string, round: number) => teamAt(s, "mclaren", round, d).racePace;
    const make = (status: "n1" | "equal" | "n2") => {
      const s = structuredClone(base);
      deliverPackage(s, "aero", 3, { teamId: "mclaren", playerId: "lando-norris", mateId: "oscar-piastri", status, n: 1 });
      return s;
    };
    const none = ratingsBase(base, "lando-norris", 3);
    const n1 = make("n1");
    expect(ratingsBase(n1, "lando-norris", 3)).toBeGreaterThan(none);
    expect(ratingsBase(n1, "oscar-piastri", 3)).toBeCloseTo(none, 6);
    expect(ratingsBase(n1, "oscar-piastri", 3 + RD_STAGGER)).toBeGreaterThan(none);
    expect(ratingsBase(n1, "oscar-piastri", 3 + RD_STAGGER)).toBeCloseTo(ratingsBase(n1, "lando-norris", 3 + RD_STAGGER), 6);
    const n2 = make("n2");
    expect(ratingsBase(n2, "oscar-piastri", 3)).toBeGreaterThan(ratingsBase(n2, "lando-norris", 3));
    const eq = make("equal");
    expect(ratingsBase(eq, "lando-norris", 3)).toBeCloseTo(none, 6);
    expect(ratingsBase(eq, "oscar-piastri", 4)).toBeGreaterThan(none);
    expect(ratingsBase(eq, "lando-norris", 4)).toBeCloseTo(ratingsBase(eq, "oscar-piastri", 4), 6);
  });

  it("aero parts make a car downforce-biased and engine parts low-drag; reliability parts help finishing", () => {
    const base = career("lando-norris");
    const bias = (s: Season) => { const t = teamAt(s, "mclaren", 5, "lando-norris"); return { d: t.cornering - t.straight, rel: t.reliability }; };
    const ref = bias(base);
    const aero = structuredClone(base); deliverPackage(aero, "aero", 1, { teamId: "mclaren", playerId: "lando-norris", mateId: null, status: "equal", n: 1 });
    const eng = structuredClone(base); deliverPackage(eng, "engine", 1, { teamId: "mclaren", playerId: "lando-norris", mateId: null, status: "equal", n: 1 });
    const rel = structuredClone(base); deliverPackage(rel, "reliability", 1, { teamId: "mclaren", playerId: "lando-norris", mateId: null, status: "equal", n: 1 });
    expect(bias(aero).d).toBeGreaterThan(ref.d); expect(bias(eng).d).toBeLessThan(ref.d); expect(bias(rel).rel).toBeGreaterThan(ref.rel);
  });

  it("keeps a part's effect in live car mode until recent results have caught up with it, and no longer", () => {
    const s = career("lando-norris");
    play(s, 10);
    expect(s.carMode ?? "live").toBe("live");
    const without = structuredClone(s); without.upgrades = [];
    const withPart = structuredClone(s);
    withPart.upgrades = [{ id: "u", teamId: "mclaren", round: 7, name: "Test", qualiPace: 0, racePace: 1, straight: 0, cornering: 0, reliability: 0 }];
    const delta = (round: number) => teamAt(withPart, "mclaren", round).racePace - teamAt(without, "mclaren", round).racePace;
    expect(delta(6)).toBeCloseTo(0, 6); // not delivered yet
    expect(delta(7)).toBeCloseTo(1, 6); // window = rounds 6,5,4: none has seen it
    expect(delta(8)).toBeCloseTo(0.5, 6); // round 7 (weight 0.5) now reflects it
    expect(delta(9)).toBeCloseTo(0.2, 6); // rounds 8, 7 reflect it (weights 0.5 + 0.3)
    expect(delta(10)).toBeCloseTo(0, 6); // all three recent results include the part
  });
});

describe("a full season of career depth", () => {
  it("earns R&D packages, asks press questions, tracks status and keeps all career state sane", () => {
    const s = career("oscar-piastri", "mclaren");
    play(s, 12, 31);
    const c = s.driverMode!;
    expect(c.press && PRESS_QUESTIONS[c.press.questionId]).toBeTruthy();
    expect(["n1", "equal", "n2"]).toContain(c.status);
    const rd = c.rd!;
    const total = rd.progress.aero + rd.progress.engine + rd.progress.reliability;
    expect(total + rd.delivered * RD_COST).toBeGreaterThan(20);
    expect(rd.delivered).toBeGreaterThanOrEqual(1);
    expect(s.upgrades!.length).toBeGreaterThanOrEqual(rd.delivered);
    expect(s.upgrades!.every((u) => u.teamId === "mclaren")).toBe(true);
    expect(c.teamMorale!).toBeGreaterThanOrEqual(0); expect(c.teamMorale!).toBeLessThanOrEqual(100);
    expect(c.marketValue!).toBeGreaterThanOrEqual(0); expect(c.marketValue!).toBeLessThanOrEqual(100);
    expect(c.log.some((l) => l.startsWith("R&D:"))).toBe(true);
  });

  it("lets the technical director overrule a weak vote but not a No. 1 driver's", () => {
    const overruled = (status: "n1" | "n2") => {
      let n = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const s = career("oscar-piastri", "mclaren");
        const c = s.driverMode!; c.rd!.focus = "engine"; c.politics = status === "n1" ? 0.3 : -0.3;
        play(s, 6, seed * 13);
        n += c.log.filter((l) => l.includes("overruled")).length;
      }
      return n;
    };
    expect(overruled("n2")).toBeGreaterThan(overruled("n1"));
  });

  it("rolls career depth into the next season: fresh status, halved interest, kept money and part of the R&D", () => {
    const s = career("oscar-piastri", "mclaren");
    play(s, 10, 7);
    const c = s.driverMode!;
    c.interest = { ferrari: 40 }; c.marketValue = 77; c.status = "n1";
    const before = s.ratings!.teams.mclaren.racePace;
    const next = nextCareerSeason(s, "mclaren");
    const n = next.driverMode!;
    expect(n.status).toBe("equal"); expect(n.press).toBeNull();
    expect(n.interest!.ferrari).toBe(20); expect(n.marketValue).toBe(77);
    expect(n.rd!.delivered).toBe(0);
    expect(next.upgrades).toEqual([]);
    const kept = (s.upgrades ?? []).filter((u) => !u.driverId);
    expect(next.ratings!.teams.mclaren.racePace).toBeCloseTo(before + kept.reduce((a, u) => a + u.racePace * 0.5, 0), 6);
    const old = { ...s.driverMode!, teamMorale: undefined, marketValue: undefined, interest: undefined, status: undefined, rd: undefined, press: undefined } as unknown as DriverCareer;
    expect(ensureDepth(old).rd.focus).toBe("aero");
  });
});
