import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Driver, GraphicTemplate, Season, Team } from "./types";
import { build2006, SEED_DRIVERS, SEED_TEAMS, SEED_TEMPLATES } from "./seed";
import { uid } from "./format";
import { isValidSeason } from "./aiPreset";
import { LIBRARY, buildTemplate } from "./library";
import { ensureDevelopment } from "./careerDevelopment";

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
  /** Drop broken seasons and refill missing team/driver records from the built-in library. */
  repair: () => void;
}

let CAT: { teams: Record<string, Team>; drivers: Record<string, Driver> } | null = null;
/** Every team and driver record the built-in templates know about. */
function catalog() {
  if (CAT) return CAT;
  const teams = byId(SEED_TEAMS), drivers = byId(SEED_DRIVERS);
  for (const t of LIBRARY) { const b = buildTemplate(t, {}, {}); b.teams.forEach((x) => (teams[x.id] ??= x)); b.drivers.forEach((x) => (drivers[x.id] ??= x)); }
  return (CAT = { teams, drivers });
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
      repair: () => {
        const st = get();
        const seasons = st.seasons.filter(isValidSeason).map((s) => {
          if (!s.driverMode || s.driverMode.development) return s;
          const copy = structuredClone(s);
          const born = Number(st.drivers[s.driverMode.driverId]?.dob?.slice(0, 4));
          ensureDevelopment(copy, born > 1900 ? s.year - born : undefined, st.seasons, !(born > 1900));
          return copy;
        });
        const drivers = { ...st.drivers }, teams = { ...st.teams };
        let changed = seasons.length !== st.seasons.length || seasons.some((s, i) => s !== st.seasons[i]);
        for (const s of seasons) {
          const missT = [...s.teamIds, ...s.entries.map((e) => e.teamId)].filter((id): id is string => !!id && !teams[id]);
          const missD = s.entries.map((e) => e.driverId).filter((id) => !drivers[id]);
          if (!missT.length && !missD.length) continue;
          const cat = catalog();
          missT.forEach((id) => { if (cat.teams[id]) teams[id] = cat.teams[id]; });
          missD.forEach((id) => { if (cat.drivers[id]) drivers[id] = cat.drivers[id]; });
          changed = true;
        }
        if (changed) set({ seasons, drivers, teams });
      },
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
