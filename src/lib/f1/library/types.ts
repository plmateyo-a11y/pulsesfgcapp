/** [name, nationality ISO, car number, overall rating 0-100] */
export type TplDriver = [string, string, number, number?];
/** [id, entrant name, constructor, nationality, engine, principal, color, performance tier, drivers] */
export type TplTeam = [string, string, string, string, string, string, string, string, TplDriver[]];
/** [grand prix, circuit, country, date, sprint?, cancelled?] */
export type TplRace = [string, string, string, string, boolean?, boolean?];

export interface SeasonTemplate {
  /** Competition name; omitted = Formula 1. */
  series?: string;
  year: number;
  name: string;
  points: string; // POINTS_PRESETS key
  champion: string | null;
  constructorChampion: string | null;
  qualiFormat: string;
  raceFormat: string;
  teams: TplTeam[];
  /** Drivers who enter later via transfers */
  extraDrivers?: TplDriver[];
  /** [driver name, to team id (null = leaves), effective round] */
  transfers?: [string, string | null, number][];
  races: TplRace[];
}
