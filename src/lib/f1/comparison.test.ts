import { expect, it } from "vitest";
import { compareSeasons } from "./comparison";
import { build2006, SEED_TEAMS } from "./seed";

it("compares unchanged seasons without modifying their data", () => {
  const a = build2006(), b = structuredClone(a), original = JSON.stringify(a);
  const rows = compareSeasons(a, b, "drivers", "points", {});
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r) => r.left === r.right)).toBe(true);
  expect(JSON.stringify(a)).toBe(original);
});
it("matches historical constructors by name rather than season-specific ID", () => {
  const a = build2006(), b = structuredClone(a);
  const teams = Object.fromEntries(SEED_TEAMS.map((t) => [t.id, t]));
  const old = a.teamIds[0];
  teams.replacement = { ...teams[old], id: "replacement" };
  b.teamIds = b.teamIds.map((id) => id === old ? "replacement" : id);
  b.entries.forEach((e) => { if (e.teamId === old) e.teamId = "replacement"; });
  const row = compareSeasons(a, b, "teams", "wins", teams).find((r) => r.leftId === old);
  expect(row?.rightId).toBe("replacement");
  expect(row?.left).toBe(row?.right);
});
it("normalizes points by completed races and retains missing entrants", () => {
  const a = build2006(), b = structuredClone(a);
  b.entries = []; b.races = []; b.transfers = [];
  const rows = compareSeasons(a, b, "drivers", "points", {}, true);
  expect(rows[0]?.left).toBe(134 / 18);
  expect(rows[0]?.right).toBeNull();
});