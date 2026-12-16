import type { Compound, LapFrame, RaceReplay } from "./sim";

/** Pure helpers that turn a recorded race into what the live viewer shows: timing tower, stints and commentary. */

export interface TowerRow {
  id: string;
  /** Running position, or null once the car has retired. */
  pos: number | null;
  /** Places gained (+) or lost (−) since the start of the race. */
  sinceGrid: number;
  /** Places gained (+) or lost (−) on the last lap. */
  lastLap: number;
  /** Seconds behind the leader and behind the car ahead (null for the leader and retired cars). */
  gap: number | null;
  interval: number | null;
  lapsDown: number;
  compound: Compound;
  age: number;
  stops: number;
  inPit: boolean;
  out: boolean;
}

export const lapTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(3).padStart(6, "0")}`;
};

const posMap = (f: LapFrame | undefined) => new Map((f?.cars ?? []).filter((c) => !c.out).map((c, i) => [c.id, i + 1]));

/** Timing tower after `lap` laps (0 = the grid). */
export function towerAt(replay: RaceReplay, lap: number): TowerRow[] {
  const i = Math.max(0, Math.min(replay.frames.length - 1, lap));
  const frame = replay.frames[i], prev = replay.frames[Math.max(0, i - 1)];
  const grid = posMap(replay.frames[0]), before = posMap(prev), now = posMap(frame);
  const leader = frame.cars.find((c) => !c.out);
  const avgLap = leader && frame.lap > 0 ? leader.elapsed / frame.lap : replay.baseLap;
  const stops = new Map<string, number>();
  for (let k = 1; k <= i; k++) replay.frames[k].cars.forEach((c) => { if (c.pit && !c.out) stops.set(c.id, (stops.get(c.id) ?? 0) + 1); });
  let ahead: { elapsed: number } | undefined;
  return frame.cars.map((c) => {
    const pos = c.out ? null : (now.get(c.id) ?? null);
    // The grid has no meaningful gaps: start offsets are only spacing.
    const gap = i > 0 && !c.out && leader && c.id !== leader.id ? Math.max(0, c.elapsed - leader.elapsed) : null;
    const interval = i > 0 && !c.out && ahead ? Math.max(0, c.elapsed - ahead.elapsed) : null;
    if (!c.out) ahead = c;
    return {
      id: c.id, pos, sinceGrid: pos ? (grid.get(c.id) ?? pos) - pos : 0, lastLap: pos && i > 0 ? (before.get(c.id) ?? pos) - pos : 0,
      gap, interval, lapsDown: gap && gap > avgLap ? Math.floor(gap / avgLap) : 0, compound: c.compound, age: c.age, stops: stops.get(c.id) ?? 0, inPit: c.pit, out: c.out,
    };
  });
}

export interface Stint { compound: Compound; from: number; to: number }
export interface DriverStints { id: string; grid: number; stints: Stint[]; pitLaps: number[]; outLap: number | null }

/** Tyre stints for every driver up to `upTo` laps, in starting-grid order. Stint ends are lap boundaries (0 … laps). */
export function stintsUpTo(replay: RaceReplay, upTo = replay.laps): DriverStints[] {
  const last = Math.max(0, Math.min(replay.frames.length - 1, upTo));
  return replay.frames[0].cars.map((start, g) => {
    const stints: Stint[] = [], pitLaps: number[] = [];
    let compound = start.compound, from = 0, outLap: number | null = null;
    for (let k = 1; k <= last; k++) {
      const c = replay.frames[k].cars.find((x) => x.id === start.id);
      if (!c) continue;
      if (c.out) { outLap = k; break; }
      if (c.pit) { stints.push({ compound, from, to: k - 1 }); pitLaps.push(k); compound = c.compound; from = k - 1; }
    }
    const end = outLap ? outLap - 1 : last;
    if (end > from || !stints.length) stints.push({ compound, from, to: Math.max(from, end) });
    return { id: start.id, grid: g + 1, stints, pitLaps, outLap };
  });
}

export type CommentaryKind = "start" | "pass" | "undercut" | "pit" | "retire" | "sc" | "vsc" | "fastest" | "battle" | "lead" | "finish";
export interface CommentaryLine { lap: number; kind: CommentaryKind; text: string }

const COMPOUND_NAME: Record<Compound, string> = { soft: "Softs", medium: "Mediums", hard: "Hards" };
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const turn = (seed: string) => `Turn ${1 + (hash(seed) % 14)}`;

/**
 * Turns the raw event stream into radio-style commentary. `name` maps a driver id to the name to display (e.g. surname).
 * The feed is deliberately selective (top-of-the-order action, notable stops, fastest laps and new battles) so it stays readable.
 */
export function buildCommentary(replay: RaceReplay, name: (id: string) => string): CommentaryLine[] {
  const out: CommentaryLine[] = [];
  const add = (lap: number, kind: CommentaryKind, text: string) => out.push({ lap, kind, text });
  const { frames, events, laps } = replay;
  const pos = frames.map(posMap);
  const posAt = (lap: number, id: string) => pos[Math.max(0, Math.min(frames.length - 1, lap))].get(id) ?? 99;
  const ord = (n: number) => `P${n}`;

  // The start: who leads and who made up the most places.
  if (frames.length > 1) {
    const lead = frames[1].cars.find((c) => !c.out);
    const moves = [...pos[1]].map(([id, p]) => ({ id, gain: (pos[0].get(id) ?? p) - p, p })).sort((a, b) => b.gain - a.gain);
    const best = moves[0];
    if (lead) add(1, "start", `Lights out! ${name(lead.id)} leads into ${turn(`start${lead.id}`)}${best && best.gain >= 2 && best.id !== lead.id ? `, ${name(best.id)} gains ${best.gain} places to ${ord(best.p)}` : ""}`);
  }

  // Retirements, with the safety car attributed to the nearest driver error where there is one.
  const scEvents = events.filter((e) => e.type === "sc") as Extract<RaceReplay["events"][number], { type: "sc" }>[];
  const causeFor = (lap: number) => events.find((e) => e.type === "retire" && e.driverError && e.lap >= lap - 1 && e.lap <= lap) as Extract<RaceReplay["events"][number], { type: "retire" }> | undefined;
  for (const e of events) {
    if (e.type === "retire") add(e.lap, "retire", `${name(e.id)} is out — ${e.reason.toLowerCase()}${posAt(e.lap - 1, e.id) <= 10 ? ` (was ${ord(posAt(e.lap - 1, e.id))})` : ""}`);
    else if (e.type === "sc") {
      const cause = causeFor(e.lap);
      add(e.lap, "sc", cause ? `Safety Car deployed — ${name(cause.id)} ${cause.reason.toLowerCase()} at ${turn(`${cause.id}${e.lap}`)}` : "Safety Car deployed — debris on the racing line");
      if (e.until <= laps) add(e.until, "sc", "Safety Car in this lap — racing resumes");
    } else if (e.type === "vsc") add(e.lap, "vsc", "Virtual Safety Car — debris at the side of the track");
  }

  // Lead changes, passes, undercuts and stops.
  let leader = frames[0].cars[0]?.id;
  for (let lap = 1; lap < frames.length; lap++) {
    const now = frames[lap].cars.find((c) => !c.out)?.id;
    if (now && leader && now !== leader) add(lap, "lead", `${name(now)} takes the lead of the race from ${name(leader)}`);
    if (now) leader = now;
  }
  const leaderPassLaps = new Set(out.filter((l) => l.kind === "lead").map((l) => l.lap));
  for (const e of events) {
    if (e.type === "pass" && e.pos <= 12 && !(e.pos === 1 && leaderPassLaps.has(e.lap))) add(e.lap, "pass", `${name(e.id)} passes ${name(e.other)} for ${ord(e.pos)}`);
    else if (e.type === "pitpass" && e.pos <= 12 && !(e.pos === 1 && leaderPassLaps.has(e.lap))) {
      if (e.kind === "undercut") add(e.lap, "undercut", `${name(e.id)} undercuts ${name(e.other)} into ${turn(`pit${e.id}${e.lap}`)} and takes ${ord(e.pos)}`);
      else if (e.kind === "overcut") add(e.lap, "undercut", `${name(e.id)} stays out longer and jumps ${name(e.other)} for ${ord(e.pos)}`);
      else add(e.lap, "pass", `${name(e.id)} gains ${ord(e.pos)} as ${name(e.other)} pits`);
    } else if (e.type === "pit" && (posAt(e.lap - 1, e.id) <= 10 || e.stationary >= 4)) {
      add(e.lap, "pit", `${name(e.id)} pits for ${COMPOUND_NAME[e.compound]} (${e.stationary.toFixed(1)}s${e.stationary >= 4 ? " — slow stop" : ""})`);
    }
  }

  // Fastest laps: announce a new holder, or a new record after a long quiet spell.
  let lastFl = -99, holder = "";
  for (const e of events) {
    if (e.type !== "fastest" || e.lap < 8) continue;
    if (e.id !== holder || e.lap - lastFl >= 10) { add(e.lap, "fastest", `${name(e.id)} sets the fastest lap — ${lapTime(e.time)}`); lastFl = e.lap; }
    holder = e.id;
  }

  // New battles for the top eight: a car closing from over 1.2s to under 0.6s.
  const lastBattle = new Map<string, number>();
  let battles = 0;
  for (let lap = 2; lap < frames.length && battles < 12; lap++) {
    if (frames[lap].neutral) continue;
    const run = frames[lap].cars.filter((c) => !c.out), prev = frames[lap - 1].cars.filter((c) => !c.out);
    for (let i = 1; i < Math.min(8, run.length); i++) {
      const gap = run[i].elapsed - run[i - 1].elapsed;
      const before = prev.findIndex((c) => c.id === run[i].id), pa = prev[before - 1];
      const prevGap = before > 0 && pa?.id === run[i - 1].id ? prev[before].elapsed - pa.elapsed : Infinity;
      const key = `${run[i].id}>${run[i - 1].id}`;
      if (gap < 0.6 && prevGap > 1.2 && lap - (lastBattle.get(key) ?? -99) >= 10) {
        add(lap, "battle", `${name(run[i].id)} closes to ${gap.toFixed(1)}s behind ${name(run[i - 1].id)} for ${ord(i)}`);
        lastBattle.set(key, lap); battles++;
      }
    }
  }

  // The chequered flag.
  const fin = frames[frames.length - 1].cars.filter((c) => !c.out);
  if (fin.length) {
    const margin = fin[1] ? fin[1].elapsed - fin[0].elapsed : 0;
    add(laps, "finish", `Chequered flag! ${name(fin[0].id)} wins${fin[1] ? ` by ${margin.toFixed(1)}s from ${name(fin[1].id)}` : ""}${fin[2] ? `, ${name(fin[2].id)} completes the podium` : ""}`);
  }

  const rank: Record<CommentaryKind, number> = { start: 0, sc: 1, vsc: 1, retire: 2, lead: 3, undercut: 4, pass: 5, pit: 6, fastest: 7, battle: 8, finish: 9 };
  return out.sort((a, b) => a.lap - b.lap || rank[a.kind] - rank[b.kind]);
}
