import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import { careerSeasonCopy, playWeekend, startCareer } from "@/lib/f1/driverMode";
import { DEFAULT_SETTINGS } from "@/lib/f1/sim";
import type { Season } from "@/lib/f1/types";
import { PressPanel, RdPanel, StatusPanel } from "./CareerDepthPanels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }

let root: Root | null = null, host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.restoreAllMocks(); });

function setup() {
  const b = buildTemplate(T2024, {}, {});
  const season: Season = careerSeasonCopy(b.season, "Career");
  startCareer(season, "oscar-piastri", "mclaren", 2);
  vi.spyOn(Math, "random").mockImplementation(seeded(31));
  const rng = seeded(32);
  for (let i = 0; i < 8; i++) playWeekend(season, { qualifying: "balanced", race: "balanced", prep: "rest" }, DEFAULT_SETTINGS, rng);
  vi.restoreAllMocks();
  return { season, drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) };
}
function mount(ui: () => React.ReactElement) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  const render = () => act(() => root!.render(ui()));
  render();
  return render;
}
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const buttons = () => [...host.querySelectorAll("button")];

describe("career depth panels", () => {
  it("asks the press question, applies the chosen answer and then hides the conference", () => {
    const { season } = setup();
    expect(season.driverMode!.press).toBeTruthy();
    const before = season.driverMode!.teamMorale!;
    const render = mount(() => <PressPanel season={season} update={(fn) => fn(season)} />);
    expect(host.textContent).toContain("Press conference");
    const answers = buttons().filter((b) => /Team player|Fiery rebel|Diplomatic|Aero|Engine|Reliability/.test(b.textContent ?? ""));
    expect(answers).toHaveLength(3);
    const team = answers.find((b) => b.textContent!.includes("Team player"));
    if (team) { click(team); expect(season.driverMode!.teamMorale!).toBeGreaterThan(before); }
    else click(answers[0]);
    expect(season.driverMode!.press).toBeNull();
    render();
    expect(host.textContent).toBe("");
  });

  it("shows head-to-head, status, morale, market value and rival interest", () => {
    const { season, drivers, teams } = setup();
    season.driverMode!.interest = { ferrari: 55, redbull: 30 };
    mount(() => <StatusPanel season={season} drivers={drivers} teams={teams} />);
    const t = host.textContent!;
    for (const w of ["Teammate & team status", "Qualifying", "Race", "Points", "Team morale", "Market value", "Rival interest"]) expect(t).toContain(w);
    expect(t).toContain("Ferrari"); expect(t).toMatch(/No\. 1 driver|Equal status|No\. 2 driver/);
    expect(t).toMatch(/€\d+M/);
  });

  it("lets you vote the R&D direction and shows progress and delivered parts", () => {
    const { season } = setup();
    let render!: () => void;
    render = mount(() => <RdPanel season={season} update={(fn) => { fn(season); }} />);
    expect(host.textContent).toContain("Team R&D");
    const engine = buttons().find((b) => b.textContent === "Engine")!;
    click(engine); render();
    expect(season.driverMode!.rd!.focus).toBe("engine");
    expect(buttons().find((b) => b.textContent === "Engine")!.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toMatch(/\d+ delivered/);
    expect(host.textContent).toMatch(/Your vote decides \d+%/);
    expect(host.textContent).toContain("package");
  });
});
