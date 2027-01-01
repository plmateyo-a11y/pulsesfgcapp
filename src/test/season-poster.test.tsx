import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { useStudio } from "@/lib/f1/store";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";
import type { Result } from "@/lib/f1/types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined, host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); host?.remove(); vi.restoreAllMocks(); });
const result = (driverId: string, status: Result["status"] = "FIN"): Result => ({ driverId, grid: 1, laps: 50, time: "1:20:00", status, fastestLap: false, pointsOverride: null, lapsLed: 0 });

async function posterPage() {
  localStorage.clear();
  const built = buildTemplate(T2024, {}, {});
  const season = built.season;
  const [a, b] = season.entries.filter((entry) => entry.teamId === season.entries[0].teamId);
  const race = season.races[0];
  race.sprint = true;
  race.status = "completed";
  race.results = [result(a.driverId), result(b.driverId)];
  race.sprintResults = [result(b.driverId, "DNF"), result(a.driverId)];
  useStudio.setState({ seasons: [season], drivers: Object.fromEntries(built.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(built.teams.map((t) => [t.id, t])) });
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: [`/seasons/${season.id}/graphics`] }) });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<RouterProvider router={router} />); await router.load(); });
  await act(async () => { await Promise.resolve(); });
  const button = [...host.querySelectorAll("button")].find((x) => x.textContent === "Season poster")!;
  act(() => button.click());
  return { season, a, b };
}

describe("season poster data", () => {
  it("shows the selected driver's sprint classification and championship points from stored results", async () => {
    const { season, a } = await posterPage();
    const svg = host.querySelector('svg[aria-label$="season poster"]')!;
    expect(svg.textContent).toContain("SPRINT: 2nd");
    expect(svg.textContent).toContain(`Pts: ${season.points.race[0] + season.points.sprint[1]}`);
    expect(useStudio.getState().seasons[0].races[0].results[0].driverId).toBe(a.driverId);
  });
  it("uses the best finishing teammate's sprint result for a team poster, not the retired teammate", async () => {
    await posterPage();
    act(() => [...host.querySelectorAll("button")].find((x) => x.textContent === "Team")!.click());
    await act(async () => { await Promise.resolve(); });
    const svg = host.querySelector('svg[aria-label$="season poster"]')!;
    expect(svg.textContent).toContain("SPRINT: 2nd");
    expect(svg.textContent).toContain("WCC:");
    expect(svg.querySelector("[data-pose]")).toBeNull();
  });
});
