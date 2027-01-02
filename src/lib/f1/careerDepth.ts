import { computeSeason, isRaceDone, lineup, seasonTeamIds } from "./compute";
import { uid } from "./format";
import { teamAt } from "./sim";
import type { DriverCareer, PressContext, Race, RdFocus, RdState, Season, TeamStatus, Upgrade } from "./types";

/**
 * RPG depth for the driver career: the fight with your teammate (and the team status it earns), post-race press
 * conferences, a rival market that reacts to what you say, and a team R&D programme you steer.
 * Every function is pure or mutates only the career/season it is handed, and takes an injectable rng.
 */

type Rng = () => number;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------------ defaults

export const RD_COST = 14;
/** Rounds the prioritised driver has a new part before the team-wide copy arrives. */
export const RD_STAGGER = 2;

export const defaultRd = (): RdState => ({ focus: "aero", progress: { aero: 0, engine: 0, reliability: 0 }, delivered: 0, lastTokens: 0 });

/** Fills in the depth fields on careers saved before they existed. */
export function ensureDepth(c: DriverCareer): Required<Pick<DriverCareer, "teamMorale" | "marketValue" | "interest" | "status" | "politics" | "rd">> {
  c.teamMorale ??= 60;
  c.marketValue ??= clamp(Math.round(c.reputation * 0.8 + 10));
  c.interest ??= {};
  c.status ??= "equal";
  c.politics ??= 0;
  c.rd ??= defaultRd();
  c.press ??= null;
  return c as never;
}

/** Yearly salary in millions implied by market value (a curve: stars earn far more than the field). */
export const salaryM = (marketValue: number) => Math.round(1 + (clamp(marketValue) / 100) ** 2 * 49);

// ------------------------------------------------------------------ teammate head-to-head and status

export interface HeadToHead {
  mateId: string | null;
  /** Rounds where both drivers were in the same team. */
  rounds: number;
  raceWins: number; raceLosses: number;
  qualiWins: number; qualiLosses: number;
  points: number; matePoints: number;
  /** −1…1: positive means you are ahead of your teammate. */
  score: number;
}

const edge = (w: number, l: number) => (w - l) / Math.max(1, w + l);

/** How you stack up against whoever sits in the other car. DNFs lose to finishers; double retirements are skipped. */
export function headToHead(s: Season, driverId: string): HeadToHead {
  const stats = computeSeason(s);
  const h: HeadToHead = { mateId: null, rounds: 0, raceWins: 0, raceLosses: 0, qualiWins: 0, qualiLosses: 0, points: 0, matePoints: 0, score: 0 };
  s.races.forEach((race, i) => {
    if (!isRaceDone(race)) return;
    const ln = lineup(s, i + 1), me = ln.find((x) => x.driverId === driverId);
    const mate = me && ln.find((x) => x.teamId === me.teamId && x.driverId !== driverId);
    if (!me || !mate) return;
    h.mateId = mate.driverId; h.rounds++;
    const a = race.results.findIndex((r) => r.driverId === driverId), b = race.results.findIndex((r) => r.driverId === mate.driverId);
    const fa = a >= 0 && race.results[a].status === "FIN", fb = b >= 0 && race.results[b].status === "FIN";
    if (fa && fb) (a < b ? h.raceWins++ : h.raceLosses++);
    else if (fa !== fb) (fa ? h.raceWins++ : h.raceLosses++);
    const qa = race.quali.findIndex((q) => q.driverId === driverId), qb = race.quali.findIndex((q) => q.driverId === mate.driverId);
    if (qa >= 0 && qb >= 0) (qa < qb ? h.qualiWins++ : h.qualiLosses++);
  });
  h.points = stats.drivers[driverId]?.points ?? 0;
  h.matePoints = h.mateId ? stats.drivers[h.mateId]?.points ?? 0 : 0;
  const lead = (h.points - h.matePoints) / Math.max(10, h.points + h.matePoints);
  h.score = clamp(0.5 * lead + 0.25 * edge(h.qualiWins, h.qualiLosses) + 0.25 * edge(h.raceWins, h.raceLosses), -1, 1);
  return h;
}

export const STATUS_LABEL: Record<TeamStatus, string> = { n1: "No. 1 driver", equal: "Equal status", n2: "No. 2 driver" };

/** Status from the head-to-head, with hysteresis so it does not flip every race. Press image nudges it via `politics`. */
export function statusFrom(h: HeadToHead, current: TeamStatus = "equal", politics = 0): TeamStatus {
  if (h.rounds < 3 || !h.mateId) return current;
  const score = h.score + politics;
  if (score >= 0.2) return "n1";
  if (score <= -0.2) return "n2";
  if (current === "n1" && score >= 0.05) return "n1";
  if (current === "n2" && score <= -0.05) return "n2";
  return "equal";
}

// ------------------------------------------------------------------ press conferences

export interface PressEffects {
  morale: number; teamMorale: number; reputation: number; marketValue: number;
  /** Interest added from rival teams ranked above you / from every rival. */
  interestTop: number; interestAll: number;
  /** Nudge to the team-status score: positive = management sees a leader, negative = a troublemaker. */
  politics: number;
  /** Steers the R&D vote (technical answers only). */
  focus?: RdFocus;
}
export type PressStyle = "team" | "rebel" | "calm";
export interface PressAnswer { id: string; style: PressStyle; label: string; text: string; effects: PressEffects }
export interface PressQuestion { id: string; prompt: (c: PressContext) => string; answers: PressAnswer[] }

const none: PressEffects = { morale: 0, teamMorale: 0, reputation: 0, marketValue: 0, interestTop: 0, interestAll: 0, politics: 0 };
const fx = (e: Partial<PressEffects>): PressEffects => ({ ...none, ...e });
const A = (id: string, style: PressStyle, label: string, text: string, e: Partial<PressEffects>): PressAnswer => ({ id, style, label, text, effects: fx(e) });

const TEAM = (id: string, text: string, e: Partial<PressEffects> = {}) => A(`${id}-team`, "team", "Team player", text, { teamMorale: 6, morale: 1, politics: 0.04, interestTop: -2, ...e });
const REBEL = (id: string, text: string, e: Partial<PressEffects> = {}) => A(`${id}-rebel`, "rebel", "Fiery rebel", text, { teamMorale: -6, morale: 2, marketValue: 3, interestTop: 10, interestAll: 3, politics: -0.05, reputation: 1, ...e });
const CALM = (id: string, text: string, e: Partial<PressEffects> = {}) => A(`${id}-calm`, "calm", "Diplomatic", text, { teamMorale: 1, marketValue: 1, interestTop: 2, ...e });

export const PRESS_QUESTIONS: Record<string, PressQuestion> = {
  victory: {
    id: "victory", prompt: (c) => `You've just won the ${c.raceName}. Who deserves the credit?`,
    answers: [
      TEAM("victory", "“Every person at the factory won this with me. I just drove it.”", { teamMorale: 9, reputation: 1 }),
      REBEL("victory", "“I made the difference out there. The car was only as good as my hands.”", { marketValue: 5, interestTop: 14 }),
      CALM("victory", "“It was a complete weekend. Team, strategy and a clean race.”"),
    ],
  },
  podium: {
    id: "podium", prompt: (c) => `P${c.pos} in the ${c.raceName}. Is this the ceiling for this car, or is there more?`,
    answers: [
      TEAM("podium", "“The team keeps finding speed. We take it step by step.”"),
      REBEL("podium", "“The car can win. If the team doesn't give me the tools, I'll look elsewhere.”", { interestTop: 14, teamMorale: -8 }),
      CALM("podium", "“A strong day. We know where we can still improve.”"),
    ],
  },
  "own-error": {
    id: "own-error", prompt: (c) => `That's a retirement in the ${c.raceName}. Was that driver error?`,
    answers: [
      TEAM("own-error", "“Yes, that one is on me. I'll apologise to the guys.”", { teamMorale: 7, reputation: 0.5, marketValue: -1 }),
      REBEL("own-error", "“I was pushing because the car isn't good enough to do anything else.”", { teamMorale: -9, marketValue: 1, reputation: -1 }),
      CALM("own-error", "“We'll look at the data. It was a racing incident.”"),
    ],
  },
  "car-failure": {
    id: "car-failure", prompt: (c) => `Out of the ${c.raceName} with a technical problem. Is reliability costing you the season?`,
    answers: [
      TEAM("car-failure", "“These things happen. The mechanics work incredibly hard.”", { teamMorale: 7 }),
      REBEL("car-failure", "“It's unacceptable. We keep throwing away results.”", { teamMorale: -8, interestTop: 12, focus: "reliability" }),
      CALM("car-failure", "“Frustrating, but we'll fix it and come back stronger.”", { focus: "reliability" }),
    ],
  },
  "ahead-of-mate": {
    id: "ahead-of-mate", prompt: (c) => `You've beaten your teammate again${c.mateGap ? ` by ${c.mateGap} places` : ""}. Should the team back you as its lead driver?`,
    answers: [
      TEAM("ahead-of-mate", "“We're a team. We both push the car forward.”", { teamMorale: 5, politics: 0.01 }),
      REBEL("ahead-of-mate", "“Absolutely. The fastest driver should have the priority. The numbers say it.”", { politics: 0.1, teamMorale: -4, marketValue: 3 }),
      CALM("ahead-of-mate", "“I let the results speak. The team knows who's performing.”", { politics: 0.04 }),
    ],
  },
  "behind-mate": {
    id: "behind-mate", prompt: () => "Your teammate was ahead again. Are you worried about your standing in the team?",
    answers: [
      TEAM("behind-mate", "“He did a better job. I'll learn from it and work with the team.”", { teamMorale: 6, politics: 0.03 }),
      REBEL("behind-mate", "“The car isn't set up for me, and everyone knows it. That has to change.”", { politics: -0.08, teamMorale: -7, interestTop: 9 }),
      CALM("behind-mate", "“It's a long season. I'm focused on my own performance.”"),
    ],
  },
  midfield: {
    id: "midfield", prompt: (c) => `${c.dnf ? "No points" : `P${c.pos}`} in the ${c.raceName}. Are you already looking at other teams?`,
    answers: [
      TEAM("midfield", "“I'm fully committed here. We're building something.”", { teamMorale: 6, interestTop: -3 }),
      REBEL("midfield", "“I'm ambitious. If a front-running team calls, of course I'll listen.”", { interestTop: 16, interestAll: 6, teamMorale: -9, politics: -0.06 }),
      CALM("midfield", "“I'm happy here, but I want to fight at the front one day.”", { interestTop: 5 }),
    ],
  },
  strategy: {
    id: "strategy", prompt: (c) => `Questions over strategy in the ${c.raceName}. Did the team get it right?`,
    answers: [
      TEAM("strategy", "“We make decisions together. It was the right call with what we knew.”"),
      REBEL("strategy", "“I told them on the radio. We lost time, and I won't stay quiet about it.”", { teamMorale: -7, interestTop: 8 }),
      CALM("strategy", "“We'll debrief and make sure it works better next time.”"),
    ],
  },
  "rd-direction": {
    id: "rd-direction", prompt: () => "The factory is finalising the next development package. Where should it go?",
    answers: [
      A("rd-aero", "team", "Aero", "“Downforce. More grip in the slow corners and we'll gain tenths everywhere.”", { teamMorale: 2, focus: "aero" }),
      A("rd-engine", "calm", "Engine", "“Power. We're losing time on the straights. That's where I'd invest.”", { teamMorale: 2, focus: "engine" }),
      A("rd-rel", "calm", "Reliability", "“Make it bulletproof. Every finish is worth more than a tenth.”", { teamMorale: 2, focus: "reliability" }),
    ],
  },
};

/** Which question to ask, from how the weekend went. */
export function pickQuestion(ctx: PressContext, rng: Rng = Math.random): PressQuestion {
  if (ctx.won) return PRESS_QUESTIONS.victory;
  if (ctx.dnf) return ctx.error ? PRESS_QUESTIONS["own-error"] : PRESS_QUESTIONS["car-failure"];
  if (rng() < 0.2) return PRESS_QUESTIONS["rd-direction"];
  if (ctx.podium) return PRESS_QUESTIONS.podium;
  if (!ctx.beatMate && ctx.mateGap != null && ctx.status !== "n1") return PRESS_QUESTIONS["behind-mate"];
  if (ctx.beatMate && ctx.mateGap != null && ctx.status !== "n2" && rng() < 0.7) return PRESS_QUESTIONS["ahead-of-mate"];
  if (ctx.pos == null || ctx.pos > 10) return PRESS_QUESTIONS.midfield;
  return PRESS_QUESTIONS.strategy;
}

/** Apply the chosen answer. `rivals` splits the other teams into those ranked above you and everyone else. */
export function applyPress(c: DriverCareer, question: PressQuestion, answerId: string, rivals: { top: string[]; all: string[] }) {
  const ans = question.answers.find((a) => a.id === answerId);
  if (!ans) return false;
  const d = ensureDepth(c), e = ans.effects;
  c.morale = clamp(c.morale + e.morale);
  d.teamMorale = c.teamMorale = clamp(d.teamMorale + e.teamMorale);
  c.reputation = clamp(c.reputation + e.reputation);
  c.marketValue = clamp(d.marketValue + e.marketValue);
  c.politics = clamp(d.politics + e.politics, -0.3, 0.3);
  const interest = c.interest!;
  rivals.all.forEach((id) => { interest[id] = clamp((interest[id] ?? 0) + e.interestAll); });
  rivals.top.forEach((id) => { interest[id] = clamp((interest[id] ?? 0) + e.interestTop); });
  if (e.focus) c.rd!.focus = e.focus;
  c.press = null;
  c.log.unshift(`Press: “${ans.label}”${e.focus ? ` — pushed for ${e.focus}` : ""}`);
  return true;
}

// ------------------------------------------------------------------ R&D

/** Parts each focus produces, in rating points (one point ≈ 0.09s of lap time). */
export const RD_PACKAGE: Record<RdFocus, { label: string; qualiPace: number; racePace: number; straight: number; cornering: number; reliability: number }> = {
  aero: { label: "Aero", qualiPace: 0.8, racePace: 0.6, straight: 0, cornering: 1.2, reliability: 0 },
  engine: { label: "Engine", qualiPace: 0.6, racePace: 0.8, straight: 1.2, cornering: 0, reliability: 0 },
  reliability: { label: "Reliability", qualiPace: 0, racePace: 0.3, straight: 0, cornering: 0, reliability: 2.5 },
};

/** R&D tokens the garage earns from a weekend: good results and a happy team make development faster. */
export function tokensFor(teamBest: number | null, teamMorale: number) {
  const base = teamBest == null ? 1 : teamBest === 1 ? 5 : teamBest <= 3 ? 4 : teamBest <= 10 ? 3 : 2;
  return +(base * (0.8 + teamMorale / 250)).toFixed(2);
}

/** What the technical director would pick: shore up weak reliability first, then the car's weaker aspect. */
export function tdRecommendation(s: Season, teamId: string, round: number): RdFocus {
  const r = teamAt(s, teamId, round);
  if (r.reliability < 80) return "reliability";
  return r.straight < r.cornering ? "engine" : "aero";
}

/** Probability that your vote decides the direction, by team status. */
export const VOTE_WEIGHT: Record<TeamStatus, number> = { n1: 1, equal: 0.75, n2: 0.4 };

/** Queue a development package for delivery: the prioritised driver gets it first, then the whole team. */
export function deliverPackage(s: Season, focus: RdFocus, round: number, ctx: { teamId: string; playerId: string; mateId: string | null; status: TeamStatus; n: number }): Upgrade[] {
  const p = RD_PACKAGE[focus];
  const mk = (extra: Partial<Upgrade>): Upgrade => ({ id: uid(), teamId: ctx.teamId, round, name: `${p.label} package ${ctx.n}`, qualiPace: p.qualiPace, racePace: p.racePace, straight: p.straight, cornering: p.cornering, reliability: p.reliability, ...extra });
  const first = ctx.status === "n2" ? ctx.mateId : ctx.status === "n1" ? ctx.playerId : null;
  const made: Upgrade[] = [];
  if (first && ctx.mateId) {
    made.push(mk({ driverId: first, round, until: round + RD_STAGGER }), mk({ round: round + RD_STAGGER }));
  } else made.push(mk({ round: ctx.mateId ? round + 1 : round }));
  (s.upgrades ??= []).push(...made);
  return made;
}

// ------------------------------------------------------------------ after each race

export interface RaceOutcome { race: Race; round: number; teamId: string | null; pos: number | null; grid: number | null; dnf: boolean; error: boolean; beatMate: boolean; mateGap: number | null; teamBest: number | null }

/** Update everything the depth systems track after the player's weekend. Mutates `s.driverMode` and `s.upgrades`. */
export function afterCareerRace(s: Season, o: RaceOutcome, rng: Rng = Math.random) {
  const c = s.driverMode;
  if (!c) return;
  const d = ensureDepth(c);
  if (c.press) { c.teamMorale = clamp(d.teamMorale - 1); d.teamMorale = c.teamMorale; c.log.unshift("Press: you skipped the press conference"); }

  // Teammate fight and the status it earns.
  const h = headToHead(s, c.driverId);
  const next = statusFrom(h, d.status, d.politics);
  if (next !== d.status) c.log.unshift(next === "n1" ? "Team status: you are now the No. 1 driver — upgrades come to you first" : next === "n2" ? "Team status: your teammate has been named the No. 1 driver" : "Team status: the team now treats you as equals");
  c.status = next;

  // Garage morale follows results, and drifts back to neutral.
  const swing = o.teamBest == null ? -3 : o.teamBest <= 3 ? 4 : o.teamBest <= 10 ? 1 : -1.5;
  c.teamMorale = clamp(d.teamMorale + swing + (60 - d.teamMorale) * 0.04);

  // Rival interest fades; strong results add a little.
  Object.keys(d.interest).forEach((id) => { const v = d.interest[id] * 0.9; if (v < 1) delete d.interest[id]; else d.interest[id] = v; });
  const target = c.reputation * 0.6 + 40 * 0.4;
  const form = o.pos == null ? -1 : o.pos === 1 ? 3 : o.pos <= 3 ? 1.5 : o.pos <= 10 ? 0.5 : 0;
  c.marketValue = clamp(d.marketValue + (target - d.marketValue) * 0.04 + form);

  // R&D: tokens flow into the focus the vote decides.
  if (o.teamId) {
    const tokens = +(tokensFor(o.teamBest, c.teamMorale) * (c.development ? 0.85 + c.development.feedback / 300 : 1)).toFixed(2);
    d.rd.lastTokens = tokens;
    const td = tdRecommendation(s, o.teamId, o.round);
    const focus = rng() < VOTE_WEIGHT[next] ? d.rd.focus : td;
    if (focus !== d.rd.focus) c.log.unshift(`R&D: the technical director overruled your vote and pushed ${focus}`);
    d.rd.progress[focus] += tokens;
    if (d.rd.progress[focus] >= RD_COST) {
      d.rd.progress[focus] -= RD_COST; d.rd.delivered++;
      const ln = lineup(s, o.round), mate = ln.find((x) => x.teamId === o.teamId && x.driverId !== c.driverId)?.driverId ?? null;
      const made = deliverPackage(s, focus, o.round + 1, { teamId: o.teamId, playerId: c.driverId, mateId: mate, status: next, n: d.rd.delivered });
      c.log.unshift(`R&D: ${made[0].name} arrives${made[0].driverId ? (made[0].driverId === c.driverId ? " — you get it first" : " — your teammate gets it first") : ""}`);
    }
  }

  // Questions from the press.
  const ctx: PressContext = { round: o.round, raceName: o.race.name, pos: o.pos, grid: o.grid, won: o.pos === 1, podium: o.pos != null && o.pos <= 3, dnf: o.dnf, error: o.error, beatMate: o.beatMate, mateGap: o.mateGap, status: next };
  c.press = { questionId: pickQuestion(ctx, rng).id, ctx };
}

/** Rival teams split by whether they are ranked above the player's team. */
export function rivalTeams(s: Season, playerTeamId: string | null) {
  const standings = computeSeason(s).teamStandings.map((t) => t.id);
  const all = seasonTeamIds(s).filter((id) => id !== playerTeamId);
  const mine = standings.indexOf(playerTeamId ?? "");
  return { all, top: mine < 0 ? all : all.filter((id) => standings.indexOf(id) >= 0 && standings.indexOf(id) < mine) };
}

/** Answer the pending press conference for the player in `s`. Mutates the career. */
export function answerPress(s: Season, answerId: string) {
  const c = s.driverMode;
  if (!c?.press) return false;
  const q = PRESS_QUESTIONS[c.press.questionId];
  const team = lineup(s, Math.max(1, c.press.ctx.round)).find((x) => x.driverId === c.driverId)?.teamId ?? null;
  return !!q && applyPress(c, q, answerId, rivalTeams(s, team));
}
