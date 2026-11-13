import type { PointsSystem } from "./types";

export const POINTS_PRESETS: Record<string, PointsSystem> = {
  "Modern F1": { preset: "Modern F1", race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprint: [8, 7, 6, 5, 4, 3, 2, 1], fastestLap: 1, flTopN: 10, pole: 0 },
  "MotoGP": { preset: "MotoGP", race: [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], sprint: [], fastestLap: 0, flTopN: 0, pole: 0 },
  "Formula E": { preset: "Formula E", race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprint: [], fastestLap: 1, flTopN: 10, pole: 3 },
  "2010s": { preset: "2010s", race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], sprint: [], fastestLap: 0, flTopN: 10, pole: 0 },
  "2000s": { preset: "2000s", race: [10, 8, 6, 5, 4, 3, 2, 1], sprint: [], fastestLap: 0, flTopN: 0, pole: 0 },
  "1990s": { preset: "1990s", race: [10, 6, 4, 3, 2, 1], sprint: [], fastestLap: 0, flTopN: 0, pole: 0 },
  "1960s–70s": { preset: "1960s–70s", race: [9, 6, 4, 3, 2, 1], sprint: [], fastestLap: 0, flTopN: 0, pole: 0 },
  "1950s": { preset: "1950s", race: [8, 6, 4, 3, 2], sprint: [], fastestLap: 1, flTopN: 99, pole: 0 },
  Custom: { preset: "Custom", race: [10, 8, 6, 5, 4, 3, 2, 1], sprint: [], fastestLap: 0, flTopN: 10, pole: 0 },
};

export function presetForYear(year: number): PointsSystem {
  const p =
    year >= 2019 ? "Modern F1" : year >= 2010 ? "2010s" : year >= 2003 ? "2000s" : year >= 1991 ? "1990s" : year >= 1960 ? "1960s–70s" : "1950s";
  return structuredClone(POINTS_PRESETS[p]);
}

export const ERA_TEMPLATES = [
  { label: "1950s", year: 1955 },
  { label: "1960s", year: 1965 },
  { label: "1970s", year: 1975 },
  { label: "1980s", year: 1985 },
  { label: "1990s", year: 1995 },
  { label: "2000s", year: 2005 },
  { label: "2010s", year: 2015 },
  { label: "2020s", year: 2024 },
];
