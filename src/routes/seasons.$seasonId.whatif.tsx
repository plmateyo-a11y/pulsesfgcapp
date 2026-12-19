import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, Flag } from "@/components/f1/bits";
import { computeSeason } from "@/lib/f1/compute";
import { POINTS_PRESETS } from "@/lib/f1/points";
import { uid } from "@/lib/f1/format";
import { DNF_CAUSES, applyScenario, baseOf, championsBySystem, dnfLedger, dnfRows, fixDriverLuck, luckTable, newScenario, titleOf, titleRace } from "@/lib/f1/whatif";
import { EditsTab, LedgerTab, LuckTab, RestorePanel, SummaryCards, SystemsTab, TitleRaceTab, type Summary } from "@/components/f1/WhatIfPanels";
import type { Scenario } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/whatif")({
  head: () => ({
    meta: [
      { title: "What if — F1 Season Studio" },
      { name: "description", content: "Rewrite a season: restore retirements, change results and points systems, and see who really had the luck." },
      { property: "og:title", content: "What if — F1 Season Studio" },
      { property: "og:description", content: "Rewrite a season: restore retirements, change results and points systems, and see who really had the luck." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WhatIf,
});

type Tab = "standings" | "title" | "dnf" | "luck" | "edits" | "systems";
const TABS: [Tab, string][] = [["standings", "Standings"], ["title", "Title race"], ["dnf", "DNF ledger"], ["luck", "Luck"], ["edits", "Result edits"], ["systems", "Points systems"]];

function WhatIf() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const addSeason = useStudio((s) => s.addSeason);
  const nav = useNavigate();
  const [sel, setSel] = useState<string>("");
  const [tab, setTab] = useState<Tab>("standings");
  const scs = season?.scenarios ?? [];
  const sc = scs.find((x) => x.id === sel) ?? scs[0];

  // The ledger and luck table depend on the real results and the scenario's base rules, not on which DNFs are restored,
  // so they are keyed on a cheap signature instead of recomputing on every tick box.
  const resultsSig = season ? season.races.map((r) => `${r.id}:${r.status}:${r.results.map((x) => x.driverId + x.status + (x.runPos ?? "")).join(",")}:${r.sprintResults.length}`).join("|") : "";
  const baseKey = sc ? JSON.stringify([sc.preset, sc.excludedRaces, sc.excludedDrivers, sc.noFastestLap]) : "";
  const rows = useMemo(() => (season ? dnfRows(season) : []), [resultsSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useMemo(() => (season && sc ? computeSeason(applyScenario(season, baseOf(sc))) : null), [resultsSig, baseKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const alt = useMemo(() => (season && sc ? computeSeason(applyScenario(season, sc)) : null), [season, sc]);
  const ledger = useMemo(() => (season && sc && tab === "dnf" ? dnfLedger(season, sc) : []), [resultsSig, baseKey, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const luck = useMemo(() => (season && sc && (tab === "luck") ? luckTable(season, sc) : []), [resultsSig, baseKey, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const race = useMemo(() => (season && sc && tab === "title" ? titleRace(season, sc) : null), [season, sc, tab]);
  const systems = useMemo(() => (season && sc && tab === "systems" ? championsBySystem(season, sc) : []), [season, sc, tab]);
  if (!season || !stats) return null;

  const edit = (mut: (x: Scenario) => void) => update((s) => { const x = s.scenarios?.find((y) => y.id === sc.id); if (x) mut(x); });
  const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.splice(arr.indexOf(id), 1) : arr.push(id));
  const create = (over: Partial<Scenario> = {}) => {
    const n = newScenario((season.scenarios?.length ?? 0) + 1, over);
    update((s) => { (s.scenarios ??= []).push(n); });
    setSel(n.id);
    return n;
  };
  const duplicate = () => { const n = { ...structuredClone(sc), id: uid(), name: `${sc.name} copy` }; update((s) => { (s.scenarios ??= []).push(n); }); setSel(n.id); };
  const realPos = (id: string) => stats.driverStandings.findIndex((d) => d.id === id) + 1;
  const realTeamPos = (id: string) => stats.teamStandings.findIndex((d) => d.id === id) + 1;
  const delta = (a: number, b: number) => (b === a ? <span className="text-muted-foreground">—</span> : <span className={b > a ? "text-[var(--color-points,#4ade80)]" : "text-primary"}>{b > a ? `▲${b - a}` : `▼${a - b}`}</span>);

  const allRows = rows.filter((r) => !sc?.excludedDrivers.includes(r.driverId) && !sc?.excludedRaces.includes(r.raceId));
  const summary: Summary | null = alt && base && sc ? (() => {
    const baseById = new Map(base.driverStandings.map((d) => [d.id, d.points]));
    const diffs = alt.driverStandings.map((d) => ({ id: d.id, delta: d.points - (baseById.get(d.id) ?? 0) }));
    return {
      realTitle: titleOf(stats.driverStandings), baseTitle: titleOf(base.driverStandings), altTitle: titleOf(alt.driverStandings),
      moved: diffs.reduce((n, d) => n + Math.max(0, d.delta), 0),
      winner: diffs.reduce<{ id: string; delta: number } | null>((b, d) => (!b || d.delta > b.delta ? d : b), null),
      loser: diffs.reduce<{ id: string; delta: number } | null>((b, d) => (!b || d.delta < b.delta ? d : b), null),
    };
  })() : null;

  const starters: [string, string, () => void][] = [
    ["Perfect reliability", "Every retirement restored where the car was running", () => create({ name: "Perfect reliability", restoreCauses: [...DNF_CAUSES] })],
    ["Mechanical failures only", "Keep the crashes, undo the broken cars", () => create({ name: "No mechanical failures", restoreCauses: ["mechanical"] })],
    ["Fix the unluckiest driver", "Restore all retirements of whoever lost the most", () => {
      const worst = luckTable(season, newScenario(0)).sort((a, b) => a.net - b.net)[0];
      const n = newScenario((season.scenarios?.length ?? 0) + 1, { name: worst ? `${drivers[worst.driverId]?.name ?? worst.driverId} with luck` : "Fix his luck" });
      if (worst) fixDriverLuck(n, rows, worst.driverId);
      update((s) => { (s.scenarios ??= []).push(n); }); setSel(n.id);
    }],
    ["Blank scenario", "Start from the real season and change anything", () => create()],
  ];

  return (
    <div>
      <PageTitle actions={<button className="btn btn-primary btn-sm" onClick={() => create()}><Plus size={14} /> New scenario</button>}>What if…</PageTitle>
      {!sc ? (
        <div className="grid gap-4">
          <p className="max-w-3xl text-sm text-muted-foreground">Rewrite the {season.year} season without touching the real one. Restore retirements and see exactly what each one cost, find out who had the luck, change a result, or swap the points system. Pick a starting point:</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {starters.map(([t, d, go]) => <button key={t} className="panel grid gap-1 p-4 text-left hover:border-primary" onClick={go}><span className="font-bold">{t}</span><span className="text-xs text-muted-foreground">{d}</span></button>)}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-3 text-sm">
            <div className="flex gap-1">
              <select className="field flex-1" aria-label="Scenario" value={sc.id} onChange={(e) => setSel(e.target.value)}>{scs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <button className="btn btn-sm" title="Duplicate scenario" aria-label="Duplicate scenario" onClick={duplicate}><Copy size={12} /></button>
              <button className="btn btn-sm btn-danger" aria-label="Delete scenario" onClick={() => confirm("Delete scenario?") && update((s) => { s.scenarios = s.scenarios?.filter((x) => x.id !== sc.id); })}><Trash2 size={12} /></button>
            </div>
            <div className="panel grid gap-2 p-3">
              <div className="eyebrow">Rules</div>
              <input className="field" aria-label="Scenario name" value={sc.name} onChange={(e) => edit((x) => { x.name = e.target.value; })} />
              <select className="field" aria-label="Points system" value={sc.preset} onChange={(e) => edit((x) => { x.preset = e.target.value; })}>
                <option value="">Points: season's own</option>
                {Object.keys(POINTS_PRESETS).filter((k) => k !== "Custom").map((k) => <option key={k} value={k}>Points: {k}</option>)}
              </select>
              <label className="flex items-center gap-2"><input type="checkbox" checked={sc.noFastestLap} onChange={(e) => edit((x) => { x.noFastestLap = e.target.checked; })} /> No fastest-lap point</label>
            </div>
            <RestorePanel sc={sc} rows={allRows} edit={edit} />
            <div className="panel grid gap-1 p-3">
              <div className="eyebrow">Races counted</div>
              <div className="grid max-h-48 grid-cols-2 gap-x-2 overflow-auto">
                {season.races.map((r) => <label key={r.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!sc.excludedRaces.includes(r.id)} onChange={() => edit((x) => toggle(x.excludedRaces, r.id))} /><Flag code={r.country} /> {r.name}</label>)}
              </div>
            </div>
            <div className="panel grid gap-1 p-3">
              <div className="eyebrow">Drivers who never raced</div>
              <div className="grid max-h-48 grid-cols-2 gap-x-2 overflow-auto">
                {stats.driverStandings.map((d) => <label key={d.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={sc.excludedDrivers.includes(d.id)} onChange={() => edit((x) => toggle(x.excludedDrivers, d.id))} /> {drivers[d.id]?.name}</label>)}
              </div>
            </div>
            <button className="btn btn-sm w-full justify-center" onClick={() => { const n = applyScenario(season, sc); n.id = uid(); n.name = `${season.name || season.year} — ${sc.name}`; n.createdAt = Date.now(); n.scenarios = []; n.races.forEach((r) => (r.id = uid())); addSeason(n); nav({ to: "/seasons/$seasonId", params: { seasonId: n.id } }); }}>Save as new season</button>
            <p className="text-xs text-muted-foreground">Your real season is never changed.</p>
          </aside>

          <div className="grid min-w-0 content-start gap-4">
            {summary && <SummaryCards s={summary} />}
            <div className="flex flex-wrap gap-1" role="tablist">
              {TABS.map(([t, l]) => <button key={t} role="tab" aria-selected={tab === t} className={`btn btn-sm ${tab === t ? "btn-primary" : "btn-ghost"}`} onClick={() => setTab(t)}>{l}{t === "edits" && (sc.edits?.length ?? 0) > 0 ? ` (${sc.edits!.length})` : ""}</button>)}
            </div>
            {tab === "standings" && alt && base && (
              <div className="grid min-w-0 gap-6 xl:grid-cols-2">
                <section>
                  <div className="eyebrow mb-2">Drivers — {drivers[alt.driverStandings[0]?.id]?.name ?? "—"} champion{alt.driverStandings[0]?.id !== stats.driverStandings[0]?.id ? " (changed!)" : ""}</div>
                  <table className="w-full text-sm" aria-label="Scenario driver standings"><thead><tr><th>Pos</th><th>Driver</th><th className="text-right">Pts</th><th className="text-right">Real</th><th className="text-right">Δ pts</th><th className="text-right">Δ</th></tr></thead>
                    <tbody>{alt.driverStandings.map((d, i) => {
                      const real = stats.drivers[d.id]?.points ?? 0, moved = d.points - real;
                      return <tr key={d.id}><td className="num">{i + 1}</td><td>{drivers[d.id]?.name}</td><td className="num text-right">{d.points}</td><td className="num text-right text-muted-foreground">P{realPos(d.id)} · {real}</td><td className={`num text-right ${moved > 0 ? "text-emerald-400" : moved < 0 ? "text-destructive" : "text-muted-foreground"}`}>{moved > 0 ? `+${moved}` : moved < 0 ? `−${-moved}` : "0"}</td><td className="text-right">{delta(realPos(d.id), i + 1)}</td></tr>;
                    })}</tbody></table>
                </section>
                <section>
                  <div className="eyebrow mb-2">Constructors</div>
                  <table className="w-full text-sm" aria-label="Scenario constructor standings"><thead><tr><th>Pos</th><th>Team</th><th className="text-right">Pts</th><th className="text-right">Real</th><th className="text-right">Δ</th></tr></thead>
                    <tbody>{alt.teamStandings.map((t, i) => <tr key={t.id}><td className="num">{i + 1}</td><td>{teams[t.id]?.name}</td><td className="num text-right">{t.points}</td><td className="num text-right text-muted-foreground">P{realTeamPos(t.id)}</td><td className="text-right">{delta(realTeamPos(t.id), i + 1)}</td></tr>)}</tbody></table>
                </section>
              </div>
            )}
            {tab === "title" && race && <TitleRaceTab race={race} />}
            {tab === "dnf" && summary && <LedgerTab season={season} sc={sc} ledger={ledger} baseTitle={summary.baseTitle} edit={edit} />}
            {tab === "luck" && <LuckTab luck={luck} rows={allRows} sc={sc} edit={edit} />}
            {tab === "edits" && <EditsTab season={season} sc={sc} edit={edit} />}
            {tab === "systems" && <SystemsTab rows={systems} current={sc.preset} edit={edit} />}
          </div>
        </div>
      )}
    </div>
  );
}
