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

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }

let root: Root | null = null, host: HTMLElement;
const text = () => host.textContent ?? "";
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
  await act(async () => { await Promise.resolve(); });
}

function seedStore() {
  const b = buildTemplate(T2024, {}, {});
  const season = b.season;
  useStudio.setState({ seasons: [season], drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) });
  return season;
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.restoreAllMocks(); });

describe("Simulation page: extended settings, full weekend, upgrades", () => {
  it("shows core settings and a titled 'Advanced race tuning' section with the five new sliders", async () => {
    const season = seedStore();
    await mount(`/seasons/${season.id}/simulation`);
    for (const l of ["Randomness", "Driver performance influence", "Crash probability"]) expect(text()).toContain(l);
    expect(text()).toContain("Advanced race tuning");
    for (const l of ["Mechanical failures", "Driver errors & spins", "Overtaking & DRS ease", "Pit stop variance & blunders", "Setup window volatility"]) expect(text()).toContain(l);
    const slider = (label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.querySelector("input")! as HTMLInputElement;
    expect(slider("Mechanical failures").value).toBe("50");
    expect(slider("Pit stop variance & blunders").value).toBe("40");
  });

  it("runs a full weekend from one button, opens the live viewer, and shows the DOTD badge on the classification", async () => {
    const season = seedStore();
    vi.spyOn(Math, "random").mockImplementation(seeded(8));
    await mount(`/seasons/${season.id}/simulation`);
    click(byText("button", /Full weekend & watch/));
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("section[aria-label='Live race viewer']")).toBeTruthy();
    click(byText("button", /Skip to end/));
    await act(async () => { await Promise.resolve(); });
    const race = useStudio.getState().seasons[0].races[0];
    expect(race.quali.length).toBeGreaterThan(0); expect(race.results.length).toBeGreaterThan(0);
    const gains = race.results.map((r, i) => (r.status === "FIN" && r.grid != null ? r.grid - (i + 1) : 0));
    const best = Math.max(...gains);
    const badge = [...host.querySelectorAll("span")].filter((e) => /^DOTD \+\d+$/.test(e.textContent ?? ""));
    expect(best).toBeGreaterThan(0); // the seeded race must give someone a DOTD so the badge path is exercised
    {
      expect(badge).toHaveLength(1);
      expect(badge[0].textContent).toBe(`DOTD +${best}`);
      expect(badge[0].className).toContain("text-emerald-400");
      expect(badge[0].closest("tr")!.textContent).toContain(useStudio.getState().drivers[race.results[gains.indexOf(best)].driverId].name.split(" ").pop());
    }
  });

  it("offers R&D package presets that fill in the part, and driver priority that stages the delivery", async () => {
    const season = seedStore();
    await mount(`/seasons/${season.id}/simulation`);
    click(byText("button", "Development"));
    await act(async () => { await Promise.resolve(); });
    const preset = [...host.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.text === "Major Floor & Venturi Tunnels"))! as HTMLSelectElement;
    expect([...preset.options].map((o) => o.text)).toEqual(["Custom part", "Major Floor & Venturi Tunnels", "Low-Drag Monza Aero Spec", "High-Downforce Wing Spec", "Engine Spec B & Cooling", "Chassis Weight Stripping"]);
    setValue(preset, "floor");
    const num = (label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.querySelector("input")! as HTMLInputElement;
    expect(num("Upgrade").value).toBe("Major Floor & Venturi Tunnels");
    expect(num("Quali +").value).toBe("1.2"); expect(num("Race +").value).toBe("1.3");
    const priority = [...host.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.text.startsWith("Driver 1 priority")))! as HTMLSelectElement;
    expect([...priority.options].map((o) => o.text)).toEqual(["Both cars (Team-wide)", "Driver 1 priority (exclusive for 2 rounds)"]);
    setValue(priority, "driver1");
    click(byText("button", /Add upgrade/));
    const ups = useStudio.getState().seasons[0].upgrades ?? [];
    expect(ups).toHaveLength(2);
    expect(ups.find((u) => u.driverId)).toMatchObject({ round: 2, until: 4, qualiPace: 1.2, racePace: 1.3 });
    expect(ups.find((u) => !u.driverId)).toMatchObject({ round: 4, name: "Major Floor & Venturi Tunnels" });
  });

  it("shows the in-season development hierarchy with baseline, upgrade count, current pace and net gain", async () => {
    const season = seedStore();
    season.upgrades = [{ id: "u1", teamId: season.teamIds[0], round: 1, name: "Test", qualiPace: 2, racePace: 3 }];
    useStudio.setState({ seasons: [season] });
    await mount(`/seasons/${season.id}/simulation`);
    click(byText("button", "Development"));
    await act(async () => { await Promise.resolve(); });
    const table = host.querySelector("table[aria-label='Development hierarchy']")!;
    expect(table).toBeTruthy();
    expect(table.textContent).toContain("Baseline pace (Round 1)");
    for (const h of ["Upgrades", "Current pace", "Net gain"]) expect(table.textContent).toContain(h);
    const rows = [...table.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(season.teamIds.length);
    expect(table.textContent).toMatch(/\+3\.0 pts/);
    expect(rows.filter((r) => /\+0\.0 pts/.test(r.textContent ?? "")).length).toBeGreaterThanOrEqual(rows.length - 2);
  });
});
