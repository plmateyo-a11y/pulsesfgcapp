import { describe, expect, it } from "vitest";
import { build2006 } from "./seed";
import { isValidSeason, parsePreset } from "./aiPreset";
import { seasonTeamIds } from "./compute";
import { livePace, teamAt } from "./sim";

describe("AI stats preset", () => {
  const s = build2006();
  const team = seasonTeamIds(s)[0], driver = s.entries[0].driverId;
  it("applies ratings from a ChatGPT reply inside a code block and clamps to 0-100", () => {
    const text = "Here you go:\n```json\n" + JSON.stringify({ teams: { [team]: { racePace: 140 } }, drivers: { [driver]: { qualiPace: 91, form: 3 } } }) + "\n```";
    const p = parsePreset(text, s);
    expect(p.teams[team].racePace).toBe(100);
    expect(p.drivers[driver].qualiPace).toBe(91);
    expect(p.form[driver]).toBe(3);
  });
  it("skips unknown IDs and rejects files with no matches", () => {
    expect(parsePreset(JSON.stringify({ teams: { nope: { racePace: 90 }, [team]: { racePace: 90 } } }), s).skipped).toEqual(["nope"]);
    expect(() => parsePreset(JSON.stringify({ teams: { nope: {} } }), s)).toThrow();
  });
  it("rejects a ratings-only file as a season backup", () => {
    expect(isValidSeason({ teams: {}, drivers: {} })).toBe(false);
    expect(isValidSeason(s)).toBe(true);
  });
});

describe("live car performance", () => {
  it("changes team pace across the season from real qualifying gaps", () => {
    const s = build2006();
    const ids = seasonTeamIds(s);
    const paces = ids.map((id) => [livePace(s, id, 2), livePace(s, id, 10)]);
    expect(paces.some(([a, b]) => a != null && b != null && Math.abs(a - b) > 0.5)).toBe(true);
  });
  it("equal machinery gives every car the same pace", () => {
    const s = { ...build2006(), carMode: "equal" as const };
    const vals = new Set(seasonTeamIds(s).map((id) => teamAt(s, id, 5).racePace));
    expect(vals.size).toBe(1);
  });
});
