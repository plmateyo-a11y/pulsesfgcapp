import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import { lineup } from "@/lib/f1/compute";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "@/lib/f1/sim";
import { towerAt } from "@/lib/f1/replay";
import type { RaceReplay } from "@/lib/f1/sim";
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

describe("RaceViewer timing tower badges", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.useRealTimers(); vi.restoreAllMocks(); });
  const rig = (seed = 7) => {
    const season = buildTemplate(T2024, {}, {}).season;
    vi.spyOn(Math, "random").mockImplementation(seeded(seed));
    const race = season.races[2];
    const replay: RaceReplay = structuredClone(simulateWeekend(season, race, defaultConditions(race), DEFAULT_SETTINGS)!.r!.replay);
    vi.restoreAllMocks();
    const ln = lineup(season, 3);
    return { replay, teamOf: (id: string) => ln.find((x) => x.driverId === id)?.teamId };
  };
  const rows = () => [...host.querySelectorAll("tbody tr")];
  const rowOf = (replay: RaceReplay, lap: number, id: string) => rows()[towerAt(replay, lap).findIndex((r) => r.id === id)];
  const pits = (r: RaceReplay) => r.events.filter((e): e is Extract<RaceReplay["events"][number], { type: "pit" }> => e.type === "pit");

  it("shows the stationary time while a car is in the pits, coloured by how quick the stop was", () => {
    const { replay, teamOf } = rig();
    const stops = pits(replay).slice(0, 3);
    expect(stops.length).toBe(3);
    [2.1, 3.2, 5.4].forEach((t, i) => { stops[i].stationary = t; });
    render(<RaceViewer replay={replay} teamOf={teamOf} />);
    const expectBadge = (i: number, label: string, tone: string) => {
      const e = stops[i];
      setSlider(e.lap);
      const cell = rowOf(replay, e.lap, e.id).querySelectorAll("td")[4];
      expect(cell.textContent).toBe(label);
      expect(cell.querySelector("span")!.className).toContain(tone);
      expect(cell.textContent).not.toContain("PIT");
    };
    expectBadge(0, "2.1s", "text-emerald-400");
    expectBadge(1, "3.2s", "text-amber-400");
    expectBadge(2, "5.4s SLOW", "text-rose-400");
  });

  it("uses the tone boundaries 2.6s and 4.0s, and falls back to PIT or the tyre when there is no stop to show", () => {
    const { replay, teamOf } = rig();
    const [a, b, c] = pits(replay);
    a.stationary = 2.5; b.stationary = 4.0; c.stationary = 4.1;
    render(<RaceViewer replay={replay} teamOf={teamOf} />);
    const tone = (e: typeof a) => { setSlider(e.lap); return rowOf(replay, e.lap, e.id).querySelectorAll("td")[4].querySelector("span")!.className; };
    expect(tone(a)).toContain("emerald"); expect(tone(b)).toContain("amber"); expect(tone(c)).toContain("rose");
    // Pit flag without a recorded stop: plain PIT badge.
    replay.events = replay.events.filter((e) => !(e.type === "pit" && e.id === a.id && e.lap === a.lap));
    act(() => root!.render(<RaceViewer replay={{ ...replay }} teamOf={teamOf} />));
    setSlider(a.lap);
    expect(rowOf(replay, a.lap, a.id).querySelectorAll("td")[4].textContent).toBe("PIT");
    // A car that is not stopping shows its tyre and age.
    setSlider(1);
    expect(rows()[0].querySelectorAll("td")[4].textContent).toMatch(/^[SMH]\d+$/);
  });

  it("puts a purple FL badge on whoever holds the fastest lap so far, and moves it when the record changes hands", () => {
    const { replay, teamOf } = rig(3); // seed 3: the fastest lap changes hands mid-race (lap 24)
    const fl = replay.events.filter((e): e is Extract<RaceReplay["events"][number], { type: "fastest" }> => e.type === "fastest");
    expect(new Set(fl.map((e) => e.id)).size).toBeGreaterThan(1);
    render(<RaceViewer replay={replay} teamOf={teamOf} />);
    const badges = () => [...host.querySelectorAll("tbody span")].filter((e) => e.textContent === "FL");
    setSlider(Math.max(0, fl[0].lap - 1));
    expect(badges()).toHaveLength(0);
    const holder = (lap: number) => fl.filter((e) => e.lap <= lap).slice(-1)[0]?.id;
    for (const lap of [fl[0].lap, replay.laps]) {
      setSlider(lap);
      expect(badges()).toHaveLength(1);
      expect(badges()[0].closest("tr")).toBe(rowOf(replay, lap, holder(lap)!));
      expect(badges()[0].className).toContain("text-purple-400");
    }
    // A lap where the record changes hands (several cars can improve it in one lap, so the holder is the last event that lap).
    const lapOfChange = Array.from({ length: replay.laps }, (_, i) => i + 1).find((l) => holder(l) && holder(l - 1) && holder(l) !== holder(l - 1))!;
    expect(lapOfChange).toBeDefined();
    setSlider(lapOfChange - 1);
    expect(badges()[0].closest("tr")).toBe(rowOf(replay, lapOfChange - 1, holder(lapOfChange - 1)!));
    setSlider(lapOfChange);
    expect(badges()).toHaveLength(1);
    expect(badges()[0].closest("tr")).toBe(rowOf(replay, lapOfChange, holder(lapOfChange)!));
  });
});
