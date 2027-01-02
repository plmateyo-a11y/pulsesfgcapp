import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { useStudio } from "@/lib/f1/store";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import { careerSeasonCopy, startCareer } from "@/lib/f1/driverMode";
import { offerTerms } from "@/lib/f1/careerMarket";
import { DEFAULT_SETTINGS, defaultConditions, simulateWeekend } from "@/lib/f1/sim";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
function seeded(seed: number) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }; }
let root: Root | null = null, host: HTMLElement;
const flush = () => act(async () => { await Promise.resolve(); });
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const button = (t: RegExp) => [...host.querySelectorAll("button")].find((b) => t.test(b.textContent ?? ""))!;
const season = () => useStudio.getState().seasons[0];

async function mount(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: [path] }) });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<RouterProvider router={router} />); await router.load(); });
  await flush();
}
function seed(prepare?: (s: ReturnType<typeof careerSeasonCopy>) => void) {
  const b = buildTemplate(T2024, {}, {});
  const s = careerSeasonCopy(b.season, "Career");
  startCareer(s, "oscar-piastri", "mclaren", 3);
  vi.spyOn(Math, "random").mockImplementation(seeded(6));
  prepare?.(s);
  useStudio.setState({ seasons: [s], drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) });
  return s;
}
beforeEach(() => localStorage.clear());
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; vi.restoreAllMocks(); });

describe("driver career page", () => {
  it("shows the contract, catches up with races simulated elsewhere, and opens the live viewer on race weekend", async () => {
    const s = seed((x) => x.races.slice(0, 2).forEach((r) => simulateWeekend(x, r, defaultConditions(r), DEFAULT_SETTINGS)));
    await mount(`/seasons/${s.id}/driver-career`);
    expect(season().driverMode!.processed).toHaveLength(2);
    expect(host.querySelector("[aria-label='Contract and transfer market']")!.textContent).toContain("McLaren");
    click(button(/Race weekend/)); await flush();
    expect(season().driverMode!.processed).toHaveLength(3);
    expect(host.querySelector("section[aria-label='Live race viewer']")).toBeTruthy();
    click(button(/Close viewer/)); click(button(/Sim next 3/)); await flush();
    expect(season().driverMode!.processed).toHaveLength(6);
  });

  it("lets you sign an offer from the market", async () => {
    const s = seed((x) => { x.driverMode!.offers = [{ ...offerTerms(x, "ferrari"), id: "o1", round: 1, expires: 20 }]; });
    await mount(`/seasons/${s.id}/driver-career`);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click(button(/^Sign$/)); await flush();
    expect(season().driverMode!.preSigned!.teamId).toBe("ferrari");
    expect(host.textContent).toContain("Signed for next season");
    expect(host.querySelector("[aria-label='Paddock news']")!.textContent).toContain("Done deal");
  });
});
