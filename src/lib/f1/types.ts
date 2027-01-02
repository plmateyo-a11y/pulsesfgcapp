export type Status = "FIN" | "DNF" | "DNS" | "DSQ" | "NC";
export const STATUSES: Status[] = ["FIN", "DNF", "DNS", "DSQ", "NC"];

export interface Driver {
  id: string;
  name: string;
  code: string;
  nationality: string; // ISO country code, e.g. "ES"
  number: number;
  dob: string;
  bio: string;
}

export interface Team {
  id: string;
  name: string;
  constructor: string;
  nationality: string;
  engine: string;
  principal: string;
  color: string; // css color for team bar
  logo?: string; // data URL
}

/** Driver registered for a season; teamId is the team at round 1 (null = joins later). */
export interface Entry {
  driverId: string;
  teamId: string | null;
  number?: number;
}

/** Array order = classification order. Team is derived from entries + transfers. */
export interface Result {
  driverId: string;
  grid: number | null;
  laps: number | null;
  time: string;
  status: Status;
  fastestLap: boolean;
  pointsOverride: number | null;
  lapsLed: number;
  reason?: string;
  pits?: number;
  /** Tyre compound the car started the race on (simulated races only). */
  startTyre?: "soft" | "medium" | "hard";
  /** Time of the fastest lap, set on the fastest car of a simulated race. */
  fastestLapTime?: string;
  /** Lap a simulated car retired on. */
  dnfLap?: number;
  /** Running position (among cars still racing) when a simulated car retired. */
  runPos?: number;
}

export interface QualiRow {
  driverId: string;
  q1: string;
  q2: string;
  q3: string;
  penalty: number;
}

export type RaceStatus = "scheduled" | "completed" | "cancelled";

export interface Race {
  id: string;
  name: string;
  circuit: string;
  country: string;
  date: string;
  sprint: boolean;
  status: RaceStatus;
  results: Result[];
  sprintResults: Result[];
  quali: QualiRow[];
  notes: string;
  /** AI-written race report, stored so it survives reloads/exports. */
  summary?: string;
}

export interface Transfer {
  id: string;
  driverId: string;
  fromTeamId: string | null;
  toTeamId: string | null;
  effectiveRound: number;
  fee: string;
  note: string;
}

export interface PointsSystem {
  preset: string;
  /** Optional driver-only dropped-score rule; constructors still count all results. */
  bestResults?: number;
  race: number[];
  sprint: number[];
  fastestLap: number;
  flTopN: number;
  pole: number;
}

export interface Season {
  id: string;
  year: number;
  name: string;
  teamIds: string[];
  entries: Entry[];
  races: Race[]; // round = index + 1
  transfers: Transfer[];
  points: PointsSystem;
  notes: string;
  createdAt: number;
  /** Season-scoped performance data for the simulator. */
  ratings?: { teams: Record<string, TeamRatings>; drivers: Record<string, DriverRatings>; form: Record<string, number> };
  upgrades?: Upgrade[];
  autoDevelopment?: boolean;
  /** How car pace is set: live from real delta-to-pole (default), or a preset/custom base. */
  carMode?: CarMode;
  qualiFormat?: string;
  raceFormat?: string;
  templateYear?: number;
  scenarios?: Scenario[];
  career?: { teamId: string; spent: number; engine?: string; log: string[] };
  /** Playable driver career. Each season is a separate copy; original seasons are untouched. */
  driverMode?: DriverCareer;
  /** Competition for non-F1 templates (MotoGP, Formula E); unset = Formula 1. */
  series?: string;
  /** How this season was produced from the previous one by the season-advance engine. */
  offseason?: { mode: "historical" | "market"; report: string[] };
}

export type CareerPrep = "train" | "sponsor" | "rest";
export type QualiApproach = "balanced" | "attack" | "safe";
export type RaceApproach = "balanced" | "attack" | "defend" | "conserve";
export type TrainingAttribute = "qualiPace" | "racePace" | "consistency" | "overtaking" | "tires" | "wet" | "starts";
export type DevelopmentAttribute = TrainingAttribute | "defending" | "feedback";
export type DevelopmentActivity = "simulator" | "physical" | "racecraft" | "qualifying" | "technical" | "mental";
export interface DevelopmentSnapshot {
  year: number; season: number; round: number; age: number; ability: number;
  ratings: Record<DevelopmentAttribute, number>; form: number;
}
export interface CareerSeasonRecord {
  year: number; season: number; starts: number; points: number; wins: number; podiums: number; position: number;
}
export interface CareerDevelopment {
  version: 1; age: number; ageEstimated: boolean; talent: number; potential: number; rate: number;
  ceilings: Record<DevelopmentAttribute, number>; speeds: Record<DevelopmentAttribute, number>;
  confidence: number; form: number; experience: number; starts: number; feedback: number;
  processed: string[]; trainingFor: string | null; milestones: string[];
  history: DevelopmentSnapshot[]; seasons: CareerSeasonRecord[];
}

export interface CareerWeekendDecision {
  prep: CareerPrep;
  qualifying: QualiApproach;
  race: RaceApproach;
  prepApplied?: boolean;
}

export interface DriverCareer {
  id: string;
  driverId: string;
  /** One-based season within the chosen career length. */
  seasonNumber: number;
  totalSeasons: number;
  reputation: number;
  morale: number;
  fitness: number;
  developmentPoints: number;
  /** Legacy points retained for backup compatibility, no longer spendable. */
  development?: CareerDevelopment;
  weekend: Record<string, CareerWeekendDecision>;
  log: string[];
  /** 0–100: how the garage feels about you. Drives R&D yield. */
  teamMorale?: number;
  /** 0–100: your standing on the driver market; sets what rivals will offer. */
  marketValue?: number;
  /** 0–100 per rival team: how keen they are to sign you. Fades over time. */
  interest?: Record<string, number>;
  /** Pecking order against the teammate, earned on track and shaped by what you say to the press. */
  status?: TeamStatus;
  /** −0.3…0.3 nudge to the status score from your press image (team player vs rebel). */
  politics?: number;
  rd?: RdState;
  /** Press conference waiting for an answer after the last race. */
  press?: PressPending | null;
}
export type TeamStatus = "n1" | "equal" | "n2";
export type RdFocus = "aero" | "engine" | "reliability";
export interface RdState {
  focus: RdFocus;
  progress: Record<RdFocus, number>;
  /** Packages delivered so far this career season. */
  delivered: number;
  /** Tokens earned after the last race. */
  lastTokens: number;
}
export interface PressContext { round: number; raceName: string; pos: number | null; grid: number | null; won: boolean; podium: boolean; dnf: boolean; error: boolean; beatMate: boolean; mateGap: number | null; status: TeamStatus }
export interface PressPending { questionId: string; ctx: PressContext }

export type CarMode = "live" | "custom" | "equal" | "compressed" | "stretched";

export interface TeamRatings { qualiPace: number; racePace: number; straight: number; cornering: number; tires: number; reliability: number; wet: number; devRate: number; upgradePotential: number }
export interface DriverRatings { qualiPace: number; racePace: number; consistency: number; overtaking: number; defending: number; tires: number; wet: number; starts: number; experience: number; mistakeRate: number }
export interface Upgrade {
  id: string; teamId: string; round: number; name: string; qualiPace: number; racePace: number;
  straight?: number; cornering?: number; reliability?: number;
  /** Only this driver's car gets the part (used to give the No. 1 driver upgrades first). */
  driverId?: string;
  /** Last round (exclusive) a driver-specific part applies; the team-wide copy takes over after that. */
  until?: number;
}

export interface GraphicSettings {
  width: number;
  height: number;
  columns: 1 | 2;
  bg: string;
  shape: string;
  font: string;
  /** Visual style: classic, minimal, bars, numbered */
  style?: "classic" | "minimal" | "bars" | "numbered";
  accent: string;
  gold: string;
  silver: string;
  bronze: string;
  dnf: string;
  other: string;
  yearScale: number;
  yearAlign: "left" | "right";
  rowScale: number;
  logoPosition: "right" | "left" | "none";
  watermark: boolean;
  watermarkText: string;
  branding?: string; // data URL
  customFont?: { name: string; data: string };
  /** How a qualifying position is written: Q3, P3 or 3rd. */
  qualiFormat?: "q" | "p" | "ordinal";
}

export interface GraphicTemplate {
  id: string;
  name: string;
  settings: GraphicSettings;
}
/** Why a car did not finish, grouped for the What-If DNF analysis. */
export type DnfCause = "mechanical" | "driver" | "collision" | "unknown";
/** A hand-made change to one race result: finish a driver in a chosen place, or retire him. */
export interface ResultEdit { id: string; raceId: string; driverId: string; kind: "finish" | "retire"; position?: number }
export interface Scenario {
  id: string; name: string; preset: string; excludedRaces: string[]; excludedDrivers: string[];
  /** Legacy "perfect reliability" switch: restores every DNF. Same as restoring all causes. */
  noDnf: boolean; noFastestLap: boolean;
  /** Causes whose DNFs are put back into the classification, at the place the car was running. */
  restoreCauses?: DnfCause[];
  /** Individual DNFs to restore, keyed `${raceId}:${session}:${driverId}`. The value is the finishing place; 0 = where he was running. */
  restore?: Record<string, number>;
  /** DNFs that stay as they were even though their cause is being restored. */
  keep?: string[];
  edits?: ResultEdit[];
}
