import { afterEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { useStudio } from "@/lib/f1/store";
import { buildTemplate } from "@/lib/f1/library";
import { T2024 } from "@/lib/f1/library/data-modern";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement;

async function mount(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: [path] }) });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<RouterProvider router={router} />); await router.load(); });
  await act(async () => { await Promise.resolve(); });
}
function seed() {
  const b = buildTemplate(T2024, {}, {});
  useStudio.setState({ seasons: [b.season], drivers: Object.fromEntries(b.drivers.map((d) => [d.id, d])), teams: Object.fromEntries(b.teams.map((t) => [t.id, t])) });
  return b.season;
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; });

describe("redesigned team and driver screens keep their features", () => {
  it("shows a card per team with placeholder badge, lineup, stats and a working remove button", async () => {
    const s = seed();
    await mount(`/seasons/${s.id}/teams`);
    const cards = [...host.querySelectorAll("article.team-card")];
    expect(cards).toHaveLength(10);
    const ferrari = cards.find((c) => c.getAttribute("aria-label") === "Ferrari")!;
    expect(ferrari.querySelector(".team-badge")!.getAttribute("aria-label")).toContain("placeholder");
    for (const w of ["Charles Leclerc", "Points", "Wins", "Podiums"]) expect(ferrari.textContent).toContain(w);
    expect(ferrari.querySelector("button[aria-label='Remove Ferrari']")).toBeTruthy();
  });

  it("shows an uploaded logo instead of the placeholder", async () => {
    const s = seed();
    const teams = useStudio.getState().teams;
    useStudio.setState({ teams: { ...teams, ferrari: { ...teams.ferrari, logo: "data:image/png;base64,AAAA" } } });
    await mount(`/seasons/${s.id}/teams`);
    const ferrari = host.querySelector("article[aria-label='Ferrari']")!;
    expect(ferrari.querySelector("img[alt='Ferrari logo']")).toBeTruthy();
    expect(ferrari.querySelector(".team-badge")).toBeNull();
  });

  it("keeps the starting-team selector on driver cards editable", async () => {
    const s = seed();
    await mount(`/seasons/${s.id}/drivers`);
    expect(host.querySelectorAll("article.team-card")).toHaveLength(s.entries.length);
    const select = host.querySelector("select[aria-label='Starting team for Charles Leclerc']") as HTMLSelectElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "haas");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(useStudio.getState().seasons[0].entries.find((e) => e.driverId === "charles-leclerc")!.teamId).toBe("haas");
  });

  it("marks the championship leader and colours standings rows by team", async () => {
    const s = seed();
    s.races[0].status = "completed";
    s.races[0].results = s.entries.slice(0, 3).map((e, i) => ({ driverId: e.driverId, grid: i + 1, laps: 50, time: "", status: "FIN" as const, fastestLap: false, pointsOverride: null, lapsLed: 0 }));
    useStudio.setState({ seasons: [s] });
    await mount(`/seasons/${s.id}/standings`);
    expect(host.querySelectorAll("tr.row-leader").length).toBe(2); // drivers and constructors
    expect((host.querySelector("tr.row-team") as HTMLElement).style.getPropertyValue("--tc")).toBeTruthy();
  });
});
