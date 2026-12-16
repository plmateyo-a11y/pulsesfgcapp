import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import { lineup } from "@/lib/f1/compute";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "@/lib/f1/sim";
import { RaceViewer } from "./RaceViewer";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }

let root: Root | null = null;
let host: HTMLElement;
const render = (ui: React.ReactElement) => { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); act(() => root!.render(ui)); };
const btn = (name: string | RegExp) => [...host.querySelectorAll("button")].find((b) => (typeof name === "string" ? (b.getAttribute("aria-label") ?? b.textContent) === name : name.test(b.getAttribute("aria-label") ?? b.textContent ?? "")))!;
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const slider = () => host.querySelector("input[type=range]") as HTMLInputElement;
const text = () => host.textContent ?? "";
const setSlider = (v: number) => act(() => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  set.call(slider(), String(v)); slider().dispatchEvent(new Event("input", { bubbles: true })); slider().dispatchEvent(new Event("change", { bubbles: true }));
});

describe("RaceViewer", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.useRealTimers(); vi.restoreAllMocks(); });
  const setup = () => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(7));
    const race = season.races[2];
    const replay = simulateWeekend(season, race, defaultConditions(race), DEFAULT_SETTINGS)!.r!.replay;
    vi.restoreAllMocks();
    const ln = lineup(season, 3);
    return { replay, teamOf: (id: string) => ln.find((x) => x.driverId === id)?.teamId };
  };

  it("plays lap by lap at the chosen speed, then finishes once", () => {
    const { replay, teamOf } = setup();
    const onFinish = vi.fn();
    render(<RaceViewer replay={replay} teamOf={teamOf} onFinish={onFinish} />);
    expect(text()).toContain("Cars are on the grid");
    act(() => { vi.advanceTimersByTime(1500); });
    expect(slider().value).toBe("1");
    click(btn("10x"));
    for (let i = 0; i < 5; i++) act(() => { vi.advanceTimersByTime(150); }); // React schedules the next lap after each render
    expect(Number(slider().value)).toBe(1 + 5);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("skips to the end: shows the chequered flag, the final order and the closing commentary", () => {
    const { replay, teamOf } = setup();
    const onFinish = vi.fn();
    render(<RaceViewer replay={replay} teamOf={teamOf} onFinish={onFinish} />);
    click(btn(/Skip to end/));
    expect(text()).toContain("Chequered flag");
    expect(text()).toContain("Chequered flag!");
    expect(text()).toContain("Lights out!");
    expect(onFinish).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll("tbody tr")).toHaveLength(replay.frames[0].cars.length);
    expect(document.querySelector("svg[aria-label^='Tyre stints']")).toBeTruthy();
  });

  it("pauses, scrubs and can replay from the start", () => {
    const { replay, teamOf } = setup();
    render(<RaceViewer replay={replay} teamOf={teamOf} />);
    click(btn("Pause"));
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(slider().value).toBe("0");
    setSlider(replay.laps);
    expect(text()).toContain("Chequered flag");
    click(btn("Replay"));
    expect(slider().value).toBe("0");
  });
});
