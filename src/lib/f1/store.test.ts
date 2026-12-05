import { beforeEach, describe, expect, it } from "vitest";
import { build2006 } from "./seed";
import { useStudio } from "./store";
import type { Season } from "./types";

describe("saved season repair", () => {
  beforeEach(() => {
    useStudio.setState({ seasons: [build2006()], drivers: {}, teams: {} });
  });

  it("drops a partial season import instead of letting it crash the dashboard", () => {
    const broken = { id: "broken", year: 2006, name: "Stats-only import" } as Season;
    useStudio.setState((s) => ({ seasons: [...s.seasons, broken] }));
    useStudio.getState().repair();
    expect(useStudio.getState().seasons.map((s) => s.id)).toEqual(["s2006"]);
  });

  it("restores missing team and driver records used by a valid season", () => {
    useStudio.getState().repair();
    const s = useStudio.getState();
    expect(s.teams.renault?.constructor).toBe("Renault");
    expect(s.drivers.alo?.name).toBe("Fernando Alonso");
  });
});
