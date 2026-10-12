import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Driver, GraphicTemplate, Season, Team } from "./types";
import { build2006, SEED_DRIVERS, SEED_TEAMS, SEED_TEMPLATES } from "./seed";
import { uid } from "./format";

interface StudioState {
  drivers: Record<string, Driver>;
  teams: Record<string, Team>;
  seasons: Season[];
  templates: GraphicTemplate[];
  addSeason: (s: Season) => void;
  updateSeason: (id: string, mut: (s: Season) => void) => void;
  deleteSeason: (id: string) => void;
  duplicateSeason: (id: string) => string | undefined;
  upsertDriver: (d: Driver) => void;
  upsertTeam: (t: Team) => void;
  saveTemplate: (t: GraphicTemplate) => void;
  deleteTemplate: (id: string) => void;
  resetSample: () => void;
}

const byId = <T extends { id: string }>(arr: T[]) => Object.fromEntries(arr.map((x) => [x.id, x]));

export const useStudio = create<StudioState>()(
  persist(
    (set, get) => ({
      drivers: byId(SEED_DRIVERS),
      teams: byId(SEED_TEAMS),
      seasons: [build2006()],
      templates: SEED_TEMPLATES,
      addSeason: (s) => set((st) => ({ seasons: [...st.seasons, s] })),
      updateSeason: (id, mut) =>
        set((st) => ({
          seasons: st.seasons.map((s) => {
            if (s.id !== id) return s;
            const c = structuredClone(s);
            mut(c);
            return c;
          }),
        })),
      deleteSeason: (id) => set((st) => ({ seasons: st.seasons.filter((s) => s.id !== id) })),
      duplicateSeason: (id) => {
        const src = get().seasons.find((s) => s.id === id);
        if (!src) return;
        const c = structuredClone(src);
        c.id = uid();
        c.name = `${src.name || src.year} (copy)`;
        c.createdAt = Date.now();
        c.races.forEach((r) => (r.id = uid()));
        c.transfers.forEach((t) => (t.id = uid()));
        set((st) => ({ seasons: [...st.seasons, c] }));
        return c.id;
      },
      upsertDriver: (d) => set((st) => ({ drivers: { ...st.drivers, [d.id]: d } })),
      upsertTeam: (t) => set((st) => ({ teams: { ...st.teams, [t.id]: t } })),
      saveTemplate: (t) =>
        set((st) => ({
          templates: st.templates.some((x) => x.id === t.id) ? st.templates.map((x) => (x.id === t.id ? t : x)) : [...st.templates, t],
        })),
      deleteTemplate: (id) => set((st) => ({ templates: st.templates.filter((t) => t.id !== id) })),
      resetSample: () =>
        set((st) => ({
          drivers: { ...byId(SEED_DRIVERS), ...st.drivers },
          teams: { ...byId(SEED_TEAMS), ...st.teams },
          seasons: [...st.seasons.filter((s) => s.id !== "s2006"), build2006()],
        })),
    }),
    { name: "f1-season-studio", version: 2, skipHydration: true, migrate: (p: any) => { if (p?.templates && !p.templates.some((t: GraphicTemplate) => t.id === "tpl-f1")) p.templates = [SEED_TEMPLATES[0], ...p.templates]; return p; } },
  ),
);

export function useSeason(id: string) {
  return useStudio((s) => s.seasons.find((x) => x.id === id));
}
