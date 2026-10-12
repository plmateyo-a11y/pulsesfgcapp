import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, Flag } from "@/components/f1/bits";
import { computeSeason } from "@/lib/f1/compute";
import { POINTS_PRESETS } from "@/lib/f1/points";
import { uid } from "@/lib/f1/format";
import type { Scenario, Season } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/whatif")({
  head: () => ({
    meta: [
      { title: "What if — F1 Season Studio" },
      { name: "description", content: "Build alternate-history scenarios and compare championships." },
      { property: "og:title", content: "What if — F1 Season Studio" },
      { property: "og:description", content: "Build alternate-history scenarios and compare championships." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WhatIf,
});

function apply(season: Season, sc: Scenario): Season {
  const s = structuredClone(season);
  if (sc.preset && POINTS_PRESETS[sc.preset]) s.points = structuredClone(POINTS_PRESETS[sc.preset]);
  s.races.forEach((r) => {
    if (sc.excludedRaces.includes(r.id)) r.status = "cancelled";
    const fix = (rs: typeof r.results) => rs.filter((x) => !sc.excludedDrivers.includes(x.driverId)).map((x) => (sc.noDnf && x.status === "DNF" ? { ...x, status: "FIN" as const } : x));
    r.results = fix(r.results);
    r.sprintResults = fix(r.sprintResults);
  });
  if (sc.noFastestLap) s.points.fastestLap = 0;
  return s;
}

function WhatIf() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const addSeason = useStudio((s) => s.addSeason);
  const nav = useNavigate();
  const [sel, setSel] = useState<string>("");
  const scs = season?.scenarios ?? [];
  const sc = scs.find((x) => x.id === sel) ?? scs[0];
  const alt = useMemo(() => (season && sc ? computeSeason(apply(season, sc)) : null), [season, sc]);
  if (!season || !stats) return null;

  const edit = (mut: (x: Scenario) => void) => update((s) => { const x = s.scenarios?.find((y) => y.id === sc.id); if (x) mut(x); });
  const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.splice(arr.indexOf(id), 1) : arr.push(id));
  const create = () => {
    const id = uid();
    update((s) => { (s.scenarios ??= []).push({ id, name: `Scenario ${(s.scenarios?.length ?? 0) + 1}`, preset: "", excludedRaces: [], excludedDrivers: [], noDnf: false, noFastestLap: false }); });
    setSel(id);
  };
  const realPos = (id: string) => stats.driverStandings.findIndex((d) => d.id === id) + 1;
  const realTeamPos = (id: string) => stats.teamStandings.findIndex((d) => d.id === id) + 1;
  const delta = (a: number, b: number) => (b === a ? <span className="text-muted-foreground">—</span> : <span className={b > a ? "text-[var(--color-points,#4ade80)]" : "text-primary"}>{b > a ? `▲${b - a}` : `▼${a - b}`}</span>);

  return (
    <div>
      <PageTitle actions={<button className="btn btn-primary btn-sm" onClick={create}><Plus size={14} /> New scenario</button>}>What if…</PageTitle>
      {!sc ? <p className="text-sm text-muted-foreground">Create a scenario to see how the {season.year} championship would change with a different points system, without certain races or drivers, or with perfect reliability. Your real season is never changed.</p> : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-3 text-sm">
            <div className="flex gap-1">
              <select className="field flex-1" value={sc.id} onChange={(e) => setSel(e.target.value)}>{scs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <button className="btn btn-sm btn-danger" onClick={() => confirm("Delete scenario?") && update((s) => { s.scenarios = s.scenarios?.filter((x) => x.id !== sc.id); })}><Trash2 size={12} /></button>
            </div>
            <div className="panel grid gap-2 p-3">
              <div className="eyebrow">Rules</div>
              <input className="field" value={sc.name} onChange={(e) => edit((x) => { x.name = e.target.value; })} />
              <select className="field" value={sc.preset} onChange={(e) => edit((x) => { x.preset = e.target.value; })}>
                <option value="">Points: season's own</option>
                {Object.keys(POINTS_PRESETS).filter((k) => k !== "Custom").map((k) => <option key={k} value={k}>Points: {k}</option>)}
              </select>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sc.noDnf} onChange={(e) => edit((x) => { x.noDnf = e.target.checked; })} /> Perfect reliability (DNFs classified)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sc.noFastestLap} onChange={(e) => edit((x) => { x.noFastestLap = e.target.checked; })} /> No fastest-lap point</label>
            </div>
            <div className="panel grid gap-1 p-3">
              <div className="eyebrow">Races counted</div>
              <div className="grid max-h-48 grid-cols-2 gap-x-2 overflow-auto">
                {season.races.map((r) => <label key={r.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!sc.excludedRaces.includes(r.id)} onChange={() => edit((x) => toggle(x.excludedRaces, r.id))} /><Flag code={r.country} /> {r.name.replace(" Grand Prix", "")}</label>)}
              </div>
            </div>
            <div className="panel grid gap-1 p-3">
              <div className="eyebrow">Drivers who never raced</div>
              <div className="grid max-h-48 grid-cols-2 gap-x-2 overflow-auto">
                {stats.driverStandings.map((d) => <label key={d.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={sc.excludedDrivers.includes(d.id)} onChange={() => edit((x) => toggle(x.excludedDrivers, d.id))} /> {drivers[d.id]?.name}</label>)}
              </div>
            </div>
            <button className="btn btn-sm w-full justify-center" onClick={() => { const n = apply(season, sc); n.id = uid(); n.name = `${season.name || season.year} — ${sc.name}`; n.createdAt = Date.now(); n.scenarios = []; n.races.forEach((r) => (r.id = uid())); addSeason(n); nav({ to: "/seasons/$seasonId", params: { seasonId: n.id } }); }}>Save as new season</button>
          </aside>
          {alt && <div className="grid min-w-0 gap-6 xl:grid-cols-2">
            <section>
              <div className="eyebrow mb-2">Drivers — {drivers[alt.driverStandings[0]?.id]?.name ?? "—"} champion{alt.driverStandings[0]?.id !== stats.driverStandings[0]?.id ? " (changed!)" : ""}</div>
              <table className="w-full text-sm"><thead><tr><th>Pos</th><th>Driver</th><th className="text-right">Pts</th><th className="text-right">Real</th><th className="text-right">Δ</th></tr></thead>
                <tbody>{alt.driverStandings.map((d, i) => <tr key={d.id}><td className="num">{i + 1}</td><td>{drivers[d.id]?.name}</td><td className="num text-right">{d.points}</td><td className="num text-right text-muted-foreground">P{realPos(d.id) || "—"}</td><td className="num text-right">{delta(i + 1, realPos(d.id))}</td></tr>)}</tbody></table>
            </section>
            <section>
              <div className="eyebrow mb-2">Constructors</div>
              <table className="w-full text-sm"><thead><tr><th>Pos</th><th>Team</th><th className="text-right">Pts</th><th className="text-right">Real</th><th className="text-right">Δ</th></tr></thead>
                <tbody>{alt.teamStandings.map((t, i) => <tr key={t.id}><td className="num">{i + 1}</td><td>{teams[t.id]?.name}</td><td className="num text-right">{t.points}</td><td className="num text-right text-muted-foreground">P{realTeamPos(t.id) || "—"}</td><td className="num text-right">{delta(i + 1, realTeamPos(t.id))}</td></tr>)}</tbody></table>
            </section>
          </div>}
        </div>
      )}
    </div>
  );
}
