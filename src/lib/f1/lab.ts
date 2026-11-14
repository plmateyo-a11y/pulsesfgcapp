import { lineup } from "./compute";
import { DEFAULT_SETTINGS, defaultConditions, defaultDriver, ensureRatings, simulateWeekend, teamPreset } from "./sim";
import type { Conditions, SimSettings } from "./sim";
import type { Race, Season } from "./types";

export const LAB_MODES = [
  { id: "normal", name: "True pace" },
  { id: "equal", name: "Equal machinery" },
  { id: "reverse", name: "Reverse grid" },
  { id: "chaos", name: "Chaos weekend" },
] as const;
export type LabMode = typeof LAB_MODES[number]["id"];
export interface LabAttempt { id: string; mode: LabMode; weather: Conditions["weather"]; race: Race; safetyCars: number }

/** Each attempt is isolated; even ratings and upgrades stay off the real season. */
export function runLab(season: Season, raceId: string, mode: LabMode, weather: Conditions["weather"], settings: SimSettings = DEFAULT_SETTINGS): Omit<LabAttempt, "id"> | null {
  const copy = structuredClone(season);
  const race = copy.races.find((r) => r.id === raceId);
  if (!race || race.status === "cancelled") return null;
  const round = copy.races.indexOf(race) + 1;
  const field = lineup(copy, round);
  if (!field.length) return null;
  race.results = []; race.sprintResults = []; race.quali = [];
  race.status = "scheduled"; race.summary = undefined;
  race.notes = `Race Lab · ${LAB_MODES.find((m) => m.id === mode)?.name} · ${weather}`;
  if (mode === "equal") {
    const ratings = ensureRatings(copy);
    field.forEach((f) => { ratings.teams[f.teamId] = teamPreset("Midfield"); });
    copy.upgrades = []; copy.autoDevelopment = false;
  }
  const c = { ...defaultConditions(race), weather };
  const st = mode === "chaos" ? { ...settings, randomness: 100, safetyCar: 100, crash: 90 } : settings;
  // A reverse grid uses the slowest qualifying time first, not entry-list order.
  simulateWeekend(copy, race, c, st, { quali: true });
  if (mode === "reverse") {
    const order = [...race.quali].reverse();
    race.quali = order.map((q, i) => ({ ...q, q1: `1:${(20 + i / 10).toFixed(3)}`, q2: "", q3: "", penalty: 0 }));
  }
  const output = simulateWeekend(copy, race, c, st, { race: true });
  return { mode, weather, race, safetyCars: output?.r?.safetyCars ?? 0 };
}

export function labRows(attempts: LabAttempt[]) {
  const rows = new Map<string, { id: string; starts: number; wins: number; podiums: number; dnfs: number; positionTotal: number }>();
  attempts.forEach((a) => a.race.results.forEach((r, i) => {
    const row = rows.get(r.driverId) ?? { id: r.driverId, starts: 0, wins: 0, podiums: 0, dnfs: 0, positionTotal: 0 };
    row.starts++; row.positionTotal += i + 1;
    if (r.status === "FIN") { if (i === 0) row.wins++; if (i < 3) row.podiums++; }
    else row.dnfs++;
    rows.set(row.id, row);
  }));
  return [...rows.values()].sort((a, b) => b.wins - a.wins || b.podiums - a.podiums || a.positionTotal / a.starts - b.positionTotal / b.starts);
}

/** Keeps the calendar/transfer IDs together; only the season needs a new ID. */
export function forkLab(season: Season, attempt: LabAttempt, id: string): Season {
  const copy = structuredClone(season);
  copy.id = id; copy.createdAt = Date.now();
  copy.name = `${season.name || season.year} — ${LAB_MODES.find((m) => m.id === attempt.mode)?.name}`;
  copy.races = copy.races.map((r) => r.id === attempt.race.id ? structuredClone(attempt.race) : r);
  return copy;
}