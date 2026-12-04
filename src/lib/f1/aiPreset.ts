import type { Driver, DriverRatings, Season, Team, TeamRatings } from "./types";
import { seasonTeamIds } from "./compute";
import { DRIVER_RATING_KEYS, TEAM_RATING_KEYS, driverR, teamR } from "./sim";

/** Stats-only preset file that ChatGPT or any AI model can write for one season. */
export interface AiPreset {
  format: "f1-studio-stats";
  season: number;
  teams: Record<string, Partial<TeamRatings>>;
  drivers: Record<string, Partial<DriverRatings> & { form?: number }>;
}

const clamp = (n: unknown) => (typeof n === "number" && isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : undefined);

export function exportPreset(s: Season): AiPreset {
  const teams: AiPreset["teams"] = {}, drivers: AiPreset["drivers"] = {};
  seasonTeamIds(s).forEach((id) => (teams[id] = { ...teamR(s, id) }));
  s.entries.forEach((e) => (drivers[e.driverId] = { ...driverR(s, e.driverId), form: s.ratings?.form[e.driverId] ?? 0 }));
  return { format: "f1-studio-stats", season: s.year, teams, drivers };
}

export function buildPrompt(s: Season, allDrivers: Record<string, Driver>, allTeams: Record<string, Team>): string {
  const ex = exportPreset(s);
  const teamLines = seasonTeamIds(s).map((id) => `- "${id}": ${allTeams[id]?.constructor ?? id} (${allTeams[id]?.engine ?? ""})`).join("\n");
  const driverLines = s.entries.map((e) => `- "${e.driverId}": ${allDrivers[e.driverId]?.name ?? e.driverId}`).join("\n");
  return `You are a Formula 1 performance analyst. Analyse the REAL ${s.year} season (${s.name}) and rate every car and driver on a 0-100 scale, based on actual qualifying gaps to pole, race pace, reliability and results from that year.

Return ONLY a JSON code block, nothing else, in exactly this format, using these exact IDs as keys:

{
  "format": "f1-studio-stats",
  "season": ${s.year},
  "teams": { "<team id>": { ${TEAM_RATING_KEYS.map(([k]) => `"${k}": 0`).join(", ")} } },
  "drivers": { "<driver id>": { ${DRIVER_RATING_KEYS.map(([k]) => `"${k}": 0`).join(", ")}, "form": 0 } }
}

Rules:
- All ratings are whole numbers 0-100. The best car of the year should be ~95, backmarkers ~70.
- "mistakeRate": higher = more errors (a champion is ~10, a rookie ~35).
- "form": -3 (poor), 0 (normal) or 3 (hot streak).
- devRate / upgradePotential: how much the team really improved during the year.
- Include every team and driver below.

Teams:
${teamLines}

Drivers:
${driverLines}

Current values for reference:
${JSON.stringify(ex)}`;
}

/** Parse AI output (JSON, possibly inside a code block). Unknown IDs are skipped, numbers clamped 0-100. */
export function parsePreset(text: string, s: Season): { teams: Record<string, TeamRatings>; drivers: Record<string, DriverRatings>; form: Record<string, number>; applied: number; skipped: string[] } {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("No JSON found in that text.");
  const data = JSON.parse(m[0]);
  if (!data || typeof data !== "object" || (!data.teams && !data.drivers)) throw new Error("The file has no \"teams\" or \"drivers\" section.");
  const teamIds = new Set(seasonTeamIds(s)), driverIds = new Set(s.entries.map((e) => e.driverId));
  const teams: Record<string, TeamRatings> = {}, drivers: Record<string, DriverRatings> = {}, form: Record<string, number> = {};
  const skipped: string[] = [];
  let applied = 0;
  Object.entries(data.teams ?? {}).forEach(([id, v]: [string, any]) => {
    if (!teamIds.has(id) || !v || typeof v !== "object") return void skipped.push(id);
    const r = { ...teamR(s, id) };
    TEAM_RATING_KEYS.forEach(([k]) => { const n = clamp(v[k]); if (n != null) r[k] = n; });
    teams[id] = r; applied++;
  });
  Object.entries(data.drivers ?? {}).forEach(([id, v]: [string, any]) => {
    if (!driverIds.has(id) || !v || typeof v !== "object") return void skipped.push(id);
    const r = { ...driverR(s, id) };
    DRIVER_RATING_KEYS.forEach(([k]) => { const n = clamp(v[k]); if (n != null) r[k] = n; });
    drivers[id] = r; applied++;
    if (typeof v.form === "number") form[id] = Math.max(-3, Math.min(3, Math.round(v.form)));
  });
  if (!applied) throw new Error("None of the IDs in that file match this season.");
  return { teams, drivers, form, applied, skipped };
}

/** True when an object has the shape of a season the app can render. */
export function isValidSeason(s: any): s is Season {
  return !!s && typeof s === "object" && typeof s.id === "string" && typeof s.year === "number" && Array.isArray(s.races) && Array.isArray(s.entries) && Array.isArray(s.transfers) && !!s.points && Array.isArray(s.teamIds);
}
