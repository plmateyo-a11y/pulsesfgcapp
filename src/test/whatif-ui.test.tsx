import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { useStudio } from "@/lib/f1/store";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "@/lib/f1/sim";
import { computeSeason } from "@/lib/f1/compute";
import { dnfRows, luckTable, newScenario, restoreTarget } from "@/lib/f1/whatif";
import type { Scenario } from "@/lib/f1/types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }

let root: Root | null = null, host: HTMLElement;
const text = () => host.textContent ?? "";
const flush = () => act(async () => { await Promise.resolve(); });
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const byText = (sel: string, t: string | RegExp) => [...host.querySelectorAll(sel)].find((e) => (typeof t === "string" ? e.textContent === t : t.test(e.textContent ?? "")))!;
const setValue = (el: HTMLSelectElement | HTMLInputElement, v: string) => act(() => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});

async function mount(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: [path] }) });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<RouterProvider router={router} />); await router.load(); });
  await flush();
}

function seedStore(scenarios: Scenario[] = []) {
  const b = buildTemplate(T2024, {}, {});
  const season = b.season;
  season.races = season.races.slice(0, 14);
  vi.spyOn(Math, "random").mockImplementation(seeded(77));
  season.races.forEach((r) => simulateWeekend(season, r, defaultConditions(r), DEFAULT_SETTINGS));
  vi.restoreAllMocks();
  season.scenarios = scenarios;
  useStudio.setState({ seasons: [season], drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) });
  return season;
}
const scenario = () => useStudio.getState().seasons[0].scenarios![0];
const tab = (name: string) => byText("button[role=tab]", new RegExp(name));

beforeEach(() => { localStorage.clear(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.restoreAllMocks(); });

describe("What-if page", () => {
  it("offers starting points, and 'Perfect reliability' restores every cause", async () => {
    const season = seedStore();
    const causes = new Set(dnfRows(season).map((r) => r.cause));
    await mount(`/seasons/${season.id}/whatif`);
    for (const t of ["Perfect reliability", "Mechanical failures only", "Fix the unluckiest driver", "Blank scenario"]) expect(text()).toContain(t);
    click(byText("button", /Perfect reliability/)); await flush();
    expect(scenario().name).toBe("Perfect reliability");
    expect(new Set(scenario().restoreCauses)).toEqual(new Set(["mechanical", "driver", "collision", "unknown"]));
    expect(causes.size).toBeGreaterThan(1);
    expect(host.querySelector("[aria-label='Scenario summary']")).toBeTruthy();
    expect(text()).toContain("Points moved by your changes");
    const moved = Number(host.querySelector("[aria-label='Scenario summary']")!.textContent!.match(/Points moved by your changes(\d+)/)![1]);
    expect(moved).toBeGreaterThan(0);
  });

  it("shows the standings with each driver's points moved against the real season", async () => {
    const season = seedStore([newScenario(1, { noDnf: true })]);
    await mount(`/seasons/${season.id}/whatif`);
    const t = host.querySelector("table[aria-label='Scenario driver standings']")!;
    expect(t.textContent).toContain("Δ pts");
    const rows = [...t.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(computeSeason(season).driverStandings.length);
    expect(rows.some((r) => /\+\d+/.test(r.querySelectorAll("td")[4].textContent ?? ""))).toBe(true);
    // Legacy 'perfect reliability' scenarios show every cause switched on.
    const chips = [...host.querySelectorAll("button[aria-pressed]")].filter((b) => /Mechanical|Driver error|Collision|Other/.test(b.textContent ?? ""));
    expect(chips.length).toBeGreaterThan(0); chips.forEach((c) => expect(c.getAttribute("aria-pressed")).toBe("true"));
  });

  it("lists every retirement in the DNF ledger and restores one with its checkbox and a chosen place", async () => {
    const season = seedStore([newScenario(1)]);
    const rows = dnfRows(season);
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("DNF ledger")); await flush();
    const table = host.querySelector("table[aria-label='DNF ledger']")!;
    expect(table).toBeTruthy();
    expect([...table.querySelectorAll("tbody tr")]).toHaveLength(rows.length);
    for (const h of ["Cause", "Running", "Gets back", "Costs rivals", "Title effect"]) expect(table.textContent).toContain(h);
    const first = rows[0];
    const tr = table.querySelector("tbody tr")!;
    expect(tr.textContent).toContain(`P${first.runPos}`);
    expect(tr.textContent).not.toContain("est.");
    const box = tr.querySelector("input[type=checkbox]") as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect((tr.querySelector("select") as HTMLSelectElement).disabled).toBe(true);
    click(box); await flush();
    expect(restoreTarget(scenario(), first)).toBe(0);
    const select = host.querySelector("table[aria-label='DNF ledger'] tbody tr select") as HTMLSelectElement;
    expect(select.disabled).toBe(false);
    setValue(select, "1"); await flush();
    expect(scenario().restore![first.key]).toBe(1);
    // Back to "where he was running".
    setValue(host.querySelector("table[aria-label='DNF ledger'] tbody tr select") as HTMLSelectElement, "0"); await flush();
    expect(restoreTarget(scenario(), first)).toBe(0);
    expect(scenario().restore![first.key] ?? 0).toBe(0);
    click(host.querySelector("table[aria-label='DNF ledger'] tbody tr input[type=checkbox]")!); await flush();
    expect(restoreTarget(scenario(), first)).toBeNull();
  });

  it("filters the ledger by driver and restores just what is shown", async () => {
    const season = seedStore([newScenario(1)]);
    const rows = dnfRows(season);
    const driver = [...new Set(rows.map((r) => r.driverId))].sort((a, b) => rows.filter((r) => r.driverId === b).length - rows.filter((r) => r.driverId === a).length)[0];
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("DNF ledger")); await flush();
    setValue(host.querySelector("select[aria-label='Driver filter']") as HTMLSelectElement, driver); await flush();
    const mine = rows.filter((r) => r.driverId === driver);
    expect(host.querySelectorAll("table[aria-label='DNF ledger'] tbody tr")).toHaveLength(mine.length);
    click(byText("button", "Restore shown")); await flush();
    mine.forEach((r) => expect(restoreTarget(scenario(), r)).not.toBeNull());
    rows.filter((r) => r.driverId !== driver).forEach((r) => expect(restoreTarget(scenario(), r)).toBeNull());
    click(byText("button", "Undo shown")); await flush();
    mine.forEach((r) => expect(restoreTarget(scenario(), r)).toBeNull());
  });

  it("ranks drivers by luck and fixes the unluckiest driver's season with one click", async () => {
    const season = seedStore([newScenario(1)]);
    const luck = [...luckTable(season, newScenario(1))].sort((a, b) => a.net - b.net);
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("Luck")); await flush();
    const table = host.querySelector("table[aria-label='Luck by driver']")!;
    const first = table.querySelector("tbody tr")!;
    expect(first.textContent).toContain(useStudio.getState().drivers[luck[0].driverId].name);
    expect(table.textContent).toContain("Net luck");
    click(byText("button", /Fix luck/)); await flush();
    dnfRows(season).filter((r) => r.driverId === luck[0].driverId).forEach((r) => expect(restoreTarget(scenario(), r)).not.toBeNull());
    expect(host.querySelector("table[aria-label='Luck by driver'] tbody tr")!.textContent).toContain("Undo");
    click(byText("button", /Undo/)); await flush();
    dnfRows(season).filter((r) => r.driverId === luck[0].driverId).forEach((r) => expect(restoreTarget(scenario(), r)).toBeNull());
  });

  it("adds a hand-made result change, shows it in the list and applies it to the standings", async () => {
    const season = seedStore([newScenario(1)]);
    const race = season.races[3];
    const underdog = race.results[race.results.length - 3].driverId;
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("Result edits")); await flush();
    const selects = [...host.querySelectorAll("select")] as HTMLSelectElement[];
    const raceSel = selects.find((s) => [...s.options].some((o) => o.text.includes(race.name)))!;
    setValue(raceSel, race.id); await flush();
    const driverSel = ([...host.querySelectorAll("select")] as HTMLSelectElement[]).find((s) => [...s.options].some((o) => o.value === underdog))!;
    setValue(driverSel, underdog); await flush();
    click(byText("button", "Add change")); await flush();
    expect(scenario().edits).toHaveLength(1);
    expect(scenario().edits![0]).toMatchObject({ raceId: race.id, driverId: underdog, kind: "finish", position: 1 });
    expect(host.querySelector("table[aria-label='Result edits']")!.textContent).toContain("Finishes P1");
    expect(tab("Result edits").textContent).toContain("(1)");
    click(tab("Standings")); await flush();
    const row = [...host.querySelectorAll("table[aria-label='Scenario driver standings'] tbody tr")].find((r) => r.textContent!.includes(useStudio.getState().drivers[underdog].name))!;
    expect(row.querySelectorAll("td")[4].textContent).toMatch(/^\+\d+/);
    click(tab("Result edits")); await flush();
    click(host.querySelector("button[aria-label='Remove change']")!); await flush();
    expect(scenario().edits).toHaveLength(0);
  });

  it("compares the champion under every points system and applies one", async () => {
    const season = seedStore([newScenario(1)]);
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("Points systems")); await flush();
    const table = host.querySelector("table[aria-label='Champion by points system']")!;
    expect(table.querySelectorAll("tbody tr").length).toBeGreaterThan(5);
    expect(table.textContent).toContain("Season's own");
    const use = [...table.querySelectorAll("button")].find((b) => b.textContent === "Use")!;
    click(use); await flush();
    expect(scenario().preset).not.toBe("");
  });

  it("saves the scenario as a new season with the restored classification and leaves the real one alone", async () => {
    const season = seedStore([newScenario(1, { noDnf: true })]);
    const realDnfs = season.races.flatMap((r) => r.results).filter((r) => r.status === "DNF").length;
    expect(realDnfs).toBeGreaterThan(0);
    await mount(`/seasons/${season.id}/whatif`);
    click(byText("button", "Save as new season")); await flush();
    const seasons = useStudio.getState().seasons;
    expect(seasons).toHaveLength(2);
    const copy = seasons.find((s) => s.id !== season.id)!;
    expect(copy.races.flatMap((r) => r.results).filter((r) => r.status === "DNF")).toHaveLength(0);
    expect(seasons.find((s) => s.id === season.id)!.races.flatMap((r) => r.results).filter((r) => r.status === "DNF")).toHaveLength(realDnfs);
  });

  it("starts a blank scenario, duplicates it and deletes it", async () => {
    const season = seedStore();
    await mount(`/seasons/${season.id}/whatif`);
    click(byText("button", /Blank scenario/)); await flush();
    expect(useStudio.getState().seasons[0].scenarios).toHaveLength(1);
    click(host.querySelector("button[aria-label='Duplicate scenario']")!); await flush();
    expect(useStudio.getState().seasons[0].scenarios).toHaveLength(2);
    expect(useStudio.getState().seasons[0].scenarios![1].name).toContain("copy");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click(host.querySelector("button[aria-label='Delete scenario']")!); await flush();
    expect(useStudio.getState().seasons[0].scenarios).toHaveLength(1);
  });

  it("plots the title race, round by round, for the real season against the scenario", async () => {
    const season = seedStore([newScenario(1, { noDnf: true })]);
    const rounds = season.races.filter((r) => r.results.length).length;
    await mount(`/seasons/${season.id}/whatif`);
    click(tab("Title race")); await flush();
    const svg = host.querySelector("svg[aria-label^='Championship points']")!;
    expect(svg).toBeTruthy();
    const paths = [...svg.querySelectorAll("path")];
    expect(paths.length).toBeGreaterThanOrEqual(4); expect(paths.length % 2).toBe(0);
    expect(paths.filter((p) => p.getAttribute("stroke-dasharray")).length).toBe(paths.length / 2);
    paths.forEach((p) => expect(p.getAttribute("d")).not.toContain("NaN"));
    expect(text()).toContain(`After round ${rounds}`);
    expect(host.querySelectorAll("table[aria-label='Leader after each round'] tbody tr")).toHaveLength(rounds);
    expect(text()).toContain("Solid = scenario");
  });
});
