import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null, host: HTMLElement;
const html = () => document.documentElement;
const flush = () => act(async () => { await Promise.resolve(); });
const click = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const card = (name: string) => [...host.querySelectorAll("button.theme-card")].find((b) => b.textContent?.includes(name) && b.querySelector(".theme-preview"))!;
const swatch = (name: string) => host.querySelector(`button[aria-label='Metro colour ${name}']`)!;
const paletteGrid = () => host.querySelector("[aria-disabled]")!;

async function mount() {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: ["/appearance"] }) });
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<RouterProvider router={router} />); await router.load(); });
  await flush();
}

beforeEach(() => {
  localStorage.clear();
  delete html().dataset.palette; delete html().dataset.metro; html().dataset.theme = "modern"; html().classList.add("dark");
});
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; });

describe("Appearance tab: Frutiger Metro", () => {
  it("lists the Frutiger Metro theme and a Metro colour section with orange, blue and green among the choices", async () => {
    await mount();
    expect(card("Frutiger Metro")).toBeTruthy();
    expect(host.textContent).toContain("Metro colour");
    const names = [...host.querySelectorAll("button[aria-label^='Metro colour ']")].map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(expect.arrayContaining(["Metro colour Orange", "Metro colour Blue", "Metro colour Green"]));
    expect(names.length).toBeGreaterThanOrEqual(3);
    names.forEach((n) => expect(host.querySelector(`button[aria-label='${n}']`)!.getAttribute("aria-pressed")).toBe("false"));
  });

  it("choosing a colour switches to the theme, applies the colour at once and remembers both", async () => {
    await mount();
    click(swatch("Orange")); await flush();
    expect(html().dataset.theme).toBe("metro");
    expect(html().dataset.metro).toBe("orange");
    expect(html().classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("f1-studio-theme")).toBe("metro");
    expect(localStorage.getItem("f1-studio-metro")).toBe("orange");
    expect(swatch("Orange").getAttribute("aria-pressed")).toBe("true");
    expect(card("Frutiger Metro").getAttribute("aria-pressed")).toBe("true");
    // The theme card's preview follows the chosen colour.
    expect((card("Frutiger Metro").querySelector(".theme-preview") as HTMLElement).style.getPropertyValue("--tp-vivid")).toBe("#ff9127");
    click(swatch("Green")); await flush();
    expect(html().dataset.metro).toBe("green");
    expect(swatch("Green").getAttribute("aria-pressed")).toBe("true");
    expect(swatch("Orange").getAttribute("aria-pressed")).toBe("false");
    expect((card("Frutiger Metro").querySelector(".theme-preview") as HTMLElement).style.getPropertyValue("--tp-vivid")).toBe("#5fc655");
  });

  it("hides the generic palette's effect inside Metro and brings it back on other themes, keeping the Metro colour", async () => {
    await mount();
    click(host.querySelector("button[aria-label='Metro colour Blue']")!); await flush();
    expect(paletteGrid().getAttribute("aria-disabled")).toBe("true");
    expect(host.textContent).toContain("Frutiger Metro uses its own tile colours");
    click(swatch("Green")); await flush();
    click(card("Modern")); await flush();
    expect(html().dataset.theme).toBe("modern");
    expect(html().classList.contains("dark")).toBe(true);
    expect(paletteGrid().getAttribute("aria-disabled")).toBe("false");
    expect(swatch("Green").getAttribute("aria-pressed")).toBe("false"); // not the active theme, so nothing is selected
    click(card("Frutiger Metro")); await flush();
    expect(html().dataset.theme).toBe("metro");
    expect(html().dataset.metro).toBe("green");
    expect(swatch("Green").getAttribute("aria-pressed")).toBe("true");
  });

  it("restores a saved Metro theme and colour when the page opens", async () => {
    localStorage.setItem("f1-studio-theme", "metro"); localStorage.setItem("f1-studio-metro", "magenta");
    await mount();
    expect(swatch("Magenta").getAttribute("aria-pressed")).toBe("true");
    expect(card("Frutiger Metro").getAttribute("aria-pressed")).toBe("true");
  });
});
