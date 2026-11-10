import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, GripVertical, Trash2, Users } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, TeamTag, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { RaceSummary } from "@/components/f1/RaceSummary";
import { flag, pad2, resultClass } from "@/lib/f1/format";
import { gridFromQuali, lineup, resultPoints, syncGrid, teamOf } from "@/lib/f1/compute";
import { STATUSES, type Race, type Result, type Season, type Status } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/races/$raceId")({
  head: () => ({ meta: [{ title: "Race editor — F1 Season Studio" }, { name: "description", content: "Edit race, sprint and qualifying results." }, { property: "og:title", content: "Race editor — F1 Season Studio" }, { property: "og:description", content: "Edit race, sprint and qualifying results." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RacePage,
});

type Tab = "results" | "sprintResults" | "quali";

function RacePage() {
  const { seasonId, raceId } = Route.useParams();
  const { season, updateRace } = useSeasonData(seasonId);
  const [tab, setTab] = useState<Tab>("results");
  const race = season?.races.find((r) => r.id === raceId);
  if (!season || !race) return <Empty>Race not found.</Empty>;
  const round = season.races.indexOf(race) + 1;
  return (
    <div>
      <Link to="/seasons/$seasonId/calendar" params={{ seasonId }} className="mb-2 inline-flex items-center text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Calendar</Link>
      <PageTitle>
        <span className="num mr-3 text-muted-foreground">R{pad2(round)}</span><Flag code={race.country} /> {race.name}
        <span className="ml-3 text-sm font-normal normal-case text-muted-foreground">{race.circuit} {race.date && `· ${race.date}`}</span>
      </PageTitle>
      <RaceSummary season={season} race={race} round={round} onSave={(s) => updateRace(raceId, (r) => { r.summary = s; })} />
      <div className="mb-3 flex gap-1 border-b">
        {(["results", ...(race.sprint ? ["sprintResults"] : []), "quali"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`border-b-2 px-3 py-2 text-sm ${tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            {t === "results" ? "Race" : t === "sprintResults" ? "Sprint" : "Qualifying"}
          </button>
        ))}
      </div>
      {tab === "quali" ? <QualiEditor season={season} race={race} round={round} update={(m) => updateRace(raceId, (r) => { m(r); syncGrid(r); })} />
        : <ResultsEditor key={tab} season={season} race={race} round={round} kind={tab} update={(m) => updateRace(raceId, m)} />}
    </div>
  );
}

function useDrivers() {
  return useStudio((s) => s.drivers);
}

function AddDriverBar({ season, round, taken, onAdd, onFill }: { season: Season; round: number; taken: Set<string>; onAdd: (id: string) => void; onFill: () => void }) {
  const drivers = useDrivers();
  const avail = lineup(season, round).filter((l) => !taken.has(l.driverId));
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      <select className="field" value="" onChange={(e) => e.target.value && onAdd(e.target.value)}>
        <option value="">+ Add driver…</option>
        {avail.map((l) => <option key={l.driverId} value={l.driverId}>{drivers[l.driverId]?.name}</option>)}
      </select>
      <button className="btn" onClick={onFill} disabled={!avail.length}><Users size={14} /> Fill with full lineup ({avail.length})</button>
      {lineup(season, round).length === 0 && <span className="self-center text-xs text-muted-foreground">No drivers in this season yet — add them on the Drivers page.</span>}
    </div>
  );
}

function ResultsEditor({ season, race, round, kind, update }: { season: Season; race: Race; round: number; kind: "results" | "sprintResults"; update: (m: (r: Race) => void) => void }) {
  const drivers = useDrivers();
  const rows = race[kind];
  const [drag, setDrag] = useState<number | null>(null);
  const sprint = kind === "sprintResults";
  const newRow = (driverId: string): Result => ({ driverId, grid: null, laps: null, time: "", status: "FIN", fastestLap: false, pointsOverride: null, lapsLed: 0 });
  const setRow = (i: number, patch: Partial<Result>) => update((r) => Object.assign(r[kind][i], patch));
  const move = (from: number, to: number) => update((r) => {
    if (to < 0 || to >= r[kind].length) return;
    const [x] = r[kind].splice(from, 1);
    r[kind].splice(to, 0, x);
  });
  const taken = new Set(rows.map((r) => r.driverId));
  const add = (ids: string[]) => update((r) => {
    ids.forEach((id) => r[kind].push(newRow(id)));
    syncGrid(r);
    if (r.status === "scheduled" && kind === "results") r.status = "completed";
  });

  return (
    <div>
      <AddDriverBar season={season} round={round} taken={taken} onAdd={(id) => add([id])} onFill={() => add(lineup(season, round).filter((l) => !taken.has(l.driverId)).map((l) => l.driverId))} />
      {rows.length === 0 ? <Empty>No results yet. Add drivers above — the row order is the finishing order. Drag rows to reorder.</Empty> : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead><tr><th></th><th>Pos</th><th>Driver</th><th>Team</th><th>Grid</th><th>Laps</th><th>Time / gap</th><th className="r">Pts</th><th>Override</th>{!sprint && <th className="c">FL</th>}<th>Status</th>{!sprint && <th>Led</th>}<th></th></tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const pts = resultPoints(season.points, r, i, sprint);
                return (
                  <tr key={r.driverId} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag != null) move(drag, i); setDrag(null); }} className={drag === i ? "opacity-40" : ""}>
                    <td className="cursor-grab text-muted-foreground"><GripVertical size={14} /></td>
                    <td className={`num font-bold ${resultClass(i + 1, r.status, pts)}`}>{r.status === "FIN" ? i + 1 : r.status}</td>
                    <td>
                      <select className="cell-input min-w-44" value={r.driverId} onChange={(e) => setRow(i, { driverId: e.target.value })}>
                        {lineup(season, round).filter((l) => l.driverId === r.driverId || !taken.has(l.driverId)).map((l) => <option key={l.driverId} value={l.driverId}>{drivers[l.driverId]?.name}</option>)}
                        {!lineup(season, round).some((l) => l.driverId === r.driverId) && <option value={r.driverId}>{drivers[r.driverId]?.name}</option>}
                      </select>
                    </td>
                    <td><TeamTag teamId={teamOf(season, r.driverId, round)} /></td>
                    <td><input className="cell-input num w-14" type="number" value={r.grid ?? ""} onChange={(e) => setRow(i, { grid: e.target.value ? +e.target.value : null })} /></td>
                    <td><input className="cell-input num w-14" type="number" value={r.laps ?? ""} onChange={(e) => setRow(i, { laps: e.target.value ? +e.target.value : null })} /></td>
                    <td><input className="cell-input num w-32" value={r.time} placeholder={i === 0 ? "1:32:14.221" : "+5.321"} onChange={(e) => setRow(i, { time: e.target.value })} /></td>
                    <td className="r num font-bold">{pts}</td>
                    <td><input className="cell-input num w-14" type="number" placeholder="auto" value={r.pointsOverride ?? ""} onChange={(e) => setRow(i, { pointsOverride: e.target.value === "" ? null : +e.target.value })} /></td>
                    {!sprint && <td className="c"><input type="radio" name="fl" checked={r.fastestLap} onChange={() => update((x) => x.results.forEach((y, k) => (y.fastestLap = k === i)))} /></td>}
                    <td><select className={`cell-input min-w-16 ${resultClass(null, r.status)}`} value={r.status} onChange={(e) => setRow(i, { status: e.target.value as Status })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                    {!sprint && <td><input className="cell-input num w-14" type="number" value={r.lapsLed} onChange={(e) => setRow(i, { lapsLed: +e.target.value || 0 })} /></td>}
                    <td className="r whitespace-nowrap">
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, i - 1)}><ArrowUp size={12} /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, i + 1)}><ArrowDown size={12} /></button>
                      <button className="btn btn-ghost btn-sm btn-danger" onClick={() => update((x) => x[kind].splice(i, 1))}><Trash2 size={12} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Points follow the season's points system ({season.points.preset}). Standings, statistics, profiles and graphics update instantly.</p>
    </div>
  );
}

function QualiEditor({ season, race, round, update }: { season: Season; race: Race; round: number; update: (m: (r: Race) => void) => void }) {
  const drivers = useDrivers();
  const grid = gridFromQuali(race);
  const taken = new Set(race.quali.map((q) => q.driverId));
  const add = (ids: string[]) => update((r) => ids.forEach((driverId) => r.quali.push({ driverId, q1: "", q2: "", q3: "", penalty: 0 })));
  const set = (i: number, patch: object) => update((r) => Object.assign(r.quali[i], patch));
  const move = (i: number, j: number) => update((r) => { if (j < 0 || j >= r.quali.length) return; [r.quali[i], r.quali[j]] = [r.quali[j], r.quali[i]]; });
  return (
    <div>
      <AddDriverBar season={season} round={round} taken={taken} onAdd={(id) => add([id])} onFill={() => add(lineup(season, round).filter((l) => !taken.has(l.driverId)).map((l) => l.driverId))} />
      {race.quali.length === 0 ? <Empty>No qualifying data. Optional — when entered, the starting grid (with penalties) is applied to the race results automatically.</Empty> : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Grid pen.</th><th>Starts</th><th></th></tr></thead>
            <tbody>{race.quali.map((q, i) => (
              <tr key={q.driverId}>
                <td className={`num font-bold ${i === 0 ? "res-win" : ""}`}>{i + 1}</td>
                <td><Flag code={drivers[q.driverId]?.nationality ?? ""} /> {drivers[q.driverId]?.name}</td>
                <td><TeamTag teamId={teamOf(season, q.driverId, round)} /></td>
                {(["q1", "q2", "q3"] as const).map((k) => <td key={k}><input className="cell-input num w-24" placeholder="1:29.708" value={q[k]} onChange={(e) => set(i, { [k]: e.target.value })} /></td>)}
                <td><input className="cell-input num w-14" type="number" value={q.penalty} onChange={(e) => set(i, { penalty: +e.target.value || 0 })} /></td>
                <td className="num">P{grid.get(q.driverId)}</td>
                <td className="r">
                  <button className="btn btn-ghost btn-sm" onClick={() => move(i, i - 1)}><ArrowUp size={12} /></button>
                  <button className="btn btn-ghost btn-sm" onClick={() => move(i, i + 1)}><ArrowDown size={12} /></button>
                  <button className="btn btn-ghost btn-sm btn-danger" onClick={() => update((r) => r.quali.splice(i, 1))}><Trash2 size={12} /></button>
                </td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
