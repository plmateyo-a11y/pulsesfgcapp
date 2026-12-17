import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Dices, Play, Plus, RotateCcw, Trash2, Tv, Zap } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { DriverLink, Empty, Flag, PageTitle, TeamLink } from "@/components/f1/bits";
import { computeSeason, isRaceDone, lineup, seasonTeamIds } from "@/lib/f1/compute";
import { pad2, uid } from "@/lib/f1/format";
import {
  DEFAULT_SETTINGS, DRIVER_RATING_KEYS, FORMS, QUALI_INCIDENT_TEXT, RD_PRESETS, TEAM_RATING_KEYS, TIER_NAMES, UPGRADE_PRIORITY_ROUNDS, buildUpgrades, defaultConditions, developmentHierarchy, driverR, ensureRatings,
  simulateWeekend, teamAt, teamPreset, teamR, trackDownforce, type Conditions, type QualiSim, type RaceReplay, type SimSettings,
} from "@/lib/f1/sim";
import type { Race, Season } from "@/lib/f1/types";
import { RaceLab } from "@/components/f1/RaceLab";
import { RaceViewer } from "@/components/f1/RaceViewer";
import { AiStats, CarModePicker } from "@/components/f1/AiStats";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/seasons/$seasonId/simulation")({
  head: () => ({ meta: [{ title: "Simulation — F1 Season Studio" }, { name: "description", content: "Performance ratings, race weekend and full-season simulation." }, { property: "og:title", content: "Simulation — F1 Season Studio" }, { property: "og:description", content: "Performance ratings, race weekend and full-season simulation." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SimulationPage,
});

type Tab = "lab" | "weekend" | "season" | "teams" | "drivers" | "upgrades" | "ai";

function SimulationPage() {
  const { seasonId } = Route.useParams();
  const { season } = useSeasonData(seasonId);
  const [tab, setTab] = useState<Tab>("weekend");
  const [st, setSt] = useState<SimSettings>(DEFAULT_SETTINGS);
  if (!season) return null;
  return (
    <div>
      <PageTitle>Simulation</PageTitle>
      <div className="mb-4 flex flex-wrap gap-1 border-b pb-2">
        {([["lab", "Race Lab"], ["weekend", "Race weekend"], ["season", "Simulate season"], ["teams", "Team ratings"], ["drivers", "Driver ratings & form"], ["upgrades", "Development"], ["ai", "AI stats"]] as [Tab, string][]).map(([t, l]) => (
          <Button key={t} variant={tab === t ? "secondary" : "ghost"} size="sm" aria-pressed={tab === t} onClick={() => setTab(t)}>{l}</Button>))}
      </div>
      {tab === "lab" && <RaceLab season={season} settings={st} />}
      {tab === "weekend" && <Weekend season={season} st={st} setSt={setSt} />}
      {tab === "season" && <SeasonSim season={season} st={st} setSt={setSt} />}
      {tab === "teams" && <><CarModePicker season={season} /><TeamRatings season={season} /></>}
      {tab === "ai" && <AiStats season={season} />}
      {tab === "drivers" && <DriverRatings season={season} />}
      {tab === "upgrades" && <Upgrades season={season} />}
    </div>
  );
}

function Slider({ label, v, on, min = 0, max = 100 }: { label: string; v: number; on: (n: number) => void; min?: number; max?: number }) {
  return (
    <label className="grid gap-1 text-xs"><span className="flex justify-between text-muted-foreground"><span>{label}</span><span className="num text-foreground">{v}</span></span>
      <input type="range" min={min} max={max} value={v} onChange={(e) => on(+e.target.value)} className="accent-[var(--primary)]" /></label>
  );
}

type CoreKey = "randomness" | "driverInfluence" | "teamInfluence" | "reliability" | "weather" | "safetyCar" | "crash";
type AdvancedKey = "mechanicalDnf" | "driverErrorRate" | "overtakingEase" | "pitStopVariance" | "setupVolatility";

function SettingsPanel({ st, setSt }: { st: SimSettings; setSt: (s: SimSettings) => void }) {
  const core = (k: CoreKey, l: string) => <Slider key={k} label={l} v={st[k]} on={(n) => setSt({ ...st, [k]: n })} />;
  const adv = (k: AdvancedKey, l: string) => <Slider key={k} label={l} v={st[k] ?? DEFAULT_SETTINGS[k] ?? 50} on={(n) => setSt({ ...st, [k]: n })} />;
  return (
    <div className="panel grid gap-3 p-3">
      <div className="eyebrow">Simulation settings</div>
      {core("randomness", "Randomness")}{core("driverInfluence", "Driver performance influence")}{core("teamInfluence", "Team performance influence")}
      {core("reliability", "Reliability influence")}{core("weather", "Weather influence")}{core("safetyCar", "Safety car probability")}{core("crash", "Crash probability")}
      <details className="grid gap-3 border-t pt-3">
        <summary className="eyebrow cursor-pointer select-none">Advanced race tuning</summary>
        <div className="mt-3 grid gap-3">
          {adv("mechanicalDnf", "Mechanical failures")}{adv("driverErrorRate", "Driver errors & spins")}{adv("overtakingEase", "Overtaking & DRS ease")}
          {adv("pitStopVariance", "Pit stop variance & blunders")}{adv("setupVolatility", "Setup window volatility")}
          <button className="btn btn-sm btn-ghost justify-center" onClick={() => setSt({ ...st, ...Object.fromEntries((["mechanicalDnf", "driverErrorRate", "overtakingEase", "pitStopVariance", "setupVolatility"] as AdvancedKey[]).map((k) => [k, DEFAULT_SETTINGS[k]])) })}>Reset advanced tuning</button>
        </div>
      </details>
    </div>
  );
}

const save = (id: string, mut: (s: Season) => void) => useStudio.getState().updateSeason(id, mut);

function Weekend({ season, st, setSt }: { season: Season; st: SimSettings; setSt: (s: SimSettings) => void }) {
  const drivers = useStudio((s) => s.drivers);
  const races = season.races.filter((r) => r.status !== "cancelled");
  const [raceId, setRaceId] = useState(() => (races.find((r) => !isRaceDone(r)) ?? races[0])?.id ?? "");
  const race = season.races.find((r) => r.id === raceId);
  const [cond, setCond] = useState<Conditions | null>(null);
  const [last, setLast] = useState<{ quali?: boolean; race?: boolean } | null>(null);
  const [log, setLog] = useState<{ sc: number; incidents: string[] } | null>(null);
  const [qlog, setQlog] = useState<Pick<QualiSim, "incidents" | "setup"> | null>(null);
  const [replay, setReplay] = useState<RaceReplay | null>(null);
  const [watching, setWatching] = useState(false);
  if (!race) return <Empty>Add races to the calendar first.</Empty>;
  const c = cond ?? defaultConditions(race);
  const round = season.races.indexOf(race) + 1;
   const run = (parts: { quali?: boolean; race?: boolean }, watch = false) => {
    if (!lineup(season, round).length) return alert("No drivers are entered for this round.");
    let res: ReturnType<typeof simulateWeekend> = null;
    save(season.id, (s) => { const r = s.races.find((x) => x.id === race.id)!; res = simulateWeekend(s, r, c, st, parts); });
    setLast(parts);
    const out = res as ReturnType<typeof simulateWeekend>;
    const rr = out?.r;
    setLog(rr ? { sc: rr.safetyCars, incidents: rr.incidents } : null);
    if (out?.q) setQlog({ incidents: out.q.incidents, setup: out.q.setup });
    if (rr?.replay) {
      setReplay(rr.replay);
      setWatching(watch);
    }
  };
  // Driver of the Day: the finisher who gained the most places from the grid.
  const dotd = race.results.reduce<{ id: string; gained: number } | null>((best, r, i) => {
    const gained = r.status === "FIN" && r.grid != null ? r.grid - (i + 1) : 0;
    return gained > 0 && (!best || gained > best.gained) ? { id: r.driverId, gained } : best;
  }, null);
  const ln = lineup(season, round);
  const teamIdOf = (driverId: string) => ln.find((x) => x.driverId === driverId)?.teamId;
  const setC = (p: Partial<Conditions>) => setCond({ ...c, ...p });
  const pole = race.quali[0];
  const parseT = (t: string) => { const [m, s] = t.split(":"); return +m * 60 + +s; };
  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <aside className="min-w-0 space-y-4 text-sm">
        <div className="panel grid gap-3 p-3">
          <div className="eyebrow">Race</div>
          <select className="field w-full" value={raceId} onChange={(e) => { setRaceId(e.target.value); setCond(null); setLog(null); setQlog(null); setReplay(null); setWatching(false); }}>
            {races.map((r) => <option key={r.id} value={r.id}>R{pad2(season.races.indexOf(r) + 1)} {r.name}{isRaceDone(r) ? " ✓" : ""}</option>)}</select>
          <div className="eyebrow">Conditions</div>
          <div className="flex gap-1">{(["dry", "wet", "mixed"] as const).map((w) => <button key={w} className={`btn btn-sm min-w-0 flex-1 px-1 capitalize ${c.weather === w ? "btn-primary" : ""}`} onClick={() => setC({ weather: w })}>{w}</button>)}</div>
          <div className="eyebrow">Track characteristics</div>
          <div className="flex gap-1">{(["high", "medium", "low"] as const).map((w) => <button key={w} className={`btn btn-sm min-w-0 flex-1 px-1 capitalize ${c.speed === w ? "btn-primary" : ""}`} onClick={() => setC({ speed: w, downforce: undefined })}>{w}</button>)}</div>
          <Slider label="Track DNA · downforce need (0 = Monza, 100 = Monaco)" v={Math.round(trackDownforce(c))} on={(downforce) => setC({ downforce })} />
          <Slider label="Overtaking difficulty" v={c.overtaking} on={(overtaking) => setC({ overtaking })} />
          <Slider label="Tire degradation" v={c.degradation} on={(degradation) => setC({ degradation })} />
          <Slider label="Track evolution" v={c.evolution} on={(evolution) => setC({ evolution })} />
          <div className="flex gap-2">
            <label className="grid flex-1 gap-1 text-xs"><span className="text-muted-foreground">Base lap (s)</span><input className="field num w-full" type="number" value={c.baseLap} onChange={(e) => setC({ baseLap: +e.target.value || 80 })} /></label>
            <label className="grid flex-1 gap-1 text-xs"><span className="text-muted-foreground">Laps</span><input className="field num w-full" type="number" value={c.laps} onChange={(e) => setC({ laps: +e.target.value || 1 })} /></label>
          </div>
        </div>
        <SettingsPanel st={st} setSt={setSt} />
             <div className="flex flex-wrap items-center gap-2">
          <button className="btn" onClick={() => run({ quali: true })} title="Simulate qualifying session only">
            <Play size={14} /> Qualifying
          </button>
          <button className="btn" onClick={() => run({ race: true }, false)} title="Simulate race instantly">
            <Zap size={14} className="text-amber-400" /> Quick race
          </button>
          <button className="btn" onClick={() => run({ race: true }, true)} title="Watch race live lap-by-lap">
            <Tv size={14} className="text-teal" /> Watch race
          </button>
          <button className="btn" onClick={() => run({ quali: true, race: true }, false)} title="Simulate quali and race instantly">
            <Zap size={14} className="text-amber-400" /> Quick weekend
          </button>
          <button className="btn btn-primary" onClick={() => run({ quali: true, race: true }, true)} title="Simulate quali and watch race live">
            <Play size={14} /> Full weekend &amp; watch
          </button>
          {last && (
            <button className="btn btn-ghost" onClick={() => run(last, false)} title="Simulate again with last settings">
              <RotateCcw size={14} /> Repeat
            </button>
          )}
        </div>
          {last && <button className="btn" onClick={() => run(last)}><RotateCcw size={14} /> Simulate again</button>}
             {replay && watching && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Tv size={13} className="text-teal" /> Live lap-by-lap broadcast
              </span>
              <button
                type="button"
                className="btn btn-sm btn-ghost text-xs"
                onClick={() => setWatching(false)}
                title="Exit live viewer and jump straight to final race classification"
              >
                <Zap size={13} /> Skip to results
              </button>
            </div>
            <RaceViewer replay={replay} teamOf={teamIdOf} onFinish={() => setWatching(false)} />
          </div>
        )}
        {isRaceDone(race) && !watching && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="eyebrow">Race {log ? `· ${log.sc} safety car${log.sc === 1 ? "" : "s"}` : ""}</h2>
              {replay && (
                <button className="btn btn-sm btn-ghost" onClick={() => setWatching(true)}>
                  <Tv size={14} className="text-teal" /> Watch race replay
                </button>
              )}
            </div>

                const best = q.q3 || q.q2 || q.q1; const ref = pole ? (pole.q3 || pole.q2 || pole.q1) : "";
                const tm = teamIdOf(q.driverId);
                return (<tr key={q.driverId}><td className="num">{i + 1}</td><td><DriverLink seasonId={season.id} driverId={q.driverId} /></td><td>{tm ? <TeamLink seasonId={season.id} teamId={tm} /> : "—"}</td>
                  <td className="r num">{q.q1}</td><td className="r num">{q.q2}</td><td className="r num">{q.q3}</td>
                  <td className="r num text-muted-foreground">{i === 0 ? "" : best && ref ? `+${(parseT(best) - parseT(ref)).toFixed(3)}` : ""}</td></tr>);
              })}</tbody>
            </table></div>
            {qlog && <QualiDrama season={season} race={race} qlog={qlog} />}
          </div>
        )}
        {replay && watching && <RaceViewer replay={replay} teamOf={teamIdOf} onFinish={() => setWatching(false)} />}
        {isRaceDone(race) && !watching && (
          <div>
            <div className="mb-2 flex items-center gap-3">
            {replay && <button className="btn btn-sm btn-ghost" onClick={() => setWatching(true)}><Play size={14} /> Watch replay</button>}
            </div>
            <h2 className="eyebrow mb-2">Race {log ? `· ${log.sc} safety car${log.sc === 1 ? "" : "s"}` : ""}</h2>
            <div className="panel overflow-x-auto"><table className="data-table">
              <thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th className="r">Grid</th><th className="r">Laps</th><th className="r">Time / reason</th><th className="r">Pits</th><th>FL</th></tr></thead>
              <tbody>{race.results.map((r, i) => (
                <tr key={r.driverId}><td className={`num ${r.status !== "FIN" ? "res-dnf" : i === 0 ? "res-win" : ""}`}>{r.status === "FIN" ? i + 1 : r.status}</td><td><DriverLink seasonId={season.id} driverId={r.driverId} />{dotd?.id === r.driverId && <> <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">DOTD +{dotd.gained}</span></>}</td>
                  <td>{teamIdOf(r.driverId) ? <TeamLink seasonId={season.id} teamId={teamIdOf(r.driverId)!} /> : "—"}</td>
                  <td className="r num">{r.grid ?? "—"}</td><td className="r num">{r.laps ?? ""}</td><td className="r num">{r.time}</td><td className="r num">{r.pits ?? ""}</td><td>{r.fastestLap ? "●" : ""}</td></tr>))}</tbody>
            </table></div>
            {log && log.incidents.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">{log.incidents.map((x) => { const [id, why, lap] = x.split(":"); return <li key={x}>Lap {lap}: {drivers[id]?.name ?? id} — {why}</li>; })}</ul>}
          </div>
        )}
      </div>
    </div>
  );
}

function QualiDrama({ season, race, qlog }: { season: Season; race: Race; qlog: Pick<QualiSim, "incidents" | "setup"> }) {
  const drivers = useStudio((s) => s.drivers);
  const teams = useStudio((s) => s.teams);
  const swings = Object.entries(qlog.setup).filter(([, v]) => Math.abs(v) >= 0.12).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
  if (!qlog.incidents.length && !swings.length) return null;
  const startPos = (id: string) => race.quali.findIndex((q) => q.driverId === id) + 1;
  return (
    <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
      {qlog.incidents.map((x, i) => (
        <li key={i}>Q{x.session}: {drivers[x.driverId]?.name ?? x.driverId} {QUALI_INCIDENT_TEXT[x.kind]} (+{x.loss.toFixed(2)}s){startPos(x.driverId) ? ` — qualifies P${startPos(x.driverId)}` : ""}</li>))}
      {swings.map(([id, v]) => (
        <li key={id}>Setup: {teams[id]?.constructor ?? id} {v > 0 ? `struggled for balance (+${v.toFixed(2)}s)` : `found the setup window (${v.toFixed(2)}s)`}</li>))}
    </ul>
  );
}

function randomConditions(c: Conditions): Conditions {
  const r = Math.random();
  return { ...c, weather: r < 0.1 ? "wet" : r < 0.18 ? "mixed" : "dry" };
}

function SeasonSim({ season, st, setSt }: { season: Season; st: SimSettings; setSt: (s: SimSettings) => void }) {
  const drivers = useStudio((s) => s.drivers);
  const teams = useStudio((s) => s.teams);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(null);
  const [summary, setSummary] = useState(false);
  const pending = season.races.filter((r) => r.status !== "cancelled" && !isRaceDone(r));
  const all = season.races.filter((r) => r.status !== "cancelled");
  const stats = useMemo(() => computeSeason(season), [season]);
  const run = async (ids: string[]) => {
    if (!ids.length) return;
    setSummary(false);
    for (let i = 0; i < ids.length; i++) {
      const name = season.races.find((r) => r.id === ids[i])?.name ?? "";
      setProgress({ done: i, total: ids.length, name });
      save(season.id, (s) => { const r = s.races.find((x) => x.id === ids[i])!; simulateWeekend(s, r, randomConditions(defaultConditions(r)), st); });
      await new Promise((r) => setTimeout(r, 120));
    }
    setProgress(null);
    setSummary(true);
  };
  const champ = stats.driverStandings[0], cons = stats.teamStandings[0];
  const top = (k: "wins" | "podiums" | "poles" | "fl") => [...stats.driverStandings].sort((a, b) => b[k] - a[k])[0];
  const name = (id?: string) => (id ? drivers[id]?.name ?? id : "—");
  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <aside className="min-w-0 space-y-4 text-sm"><SettingsPanel st={st} setSt={setSt} /></aside>
      <div className="min-w-0 space-y-4">
        <div className="panel num grid grid-cols-4 gap-3 p-3 text-center">
          {[["Races", all.length], ["Remaining", pending.length], ["Drivers", season.entries.length], ["Teams", seasonTeamIds(season).length]].map(([l, v]) => (
            <div key={l as string}><div className="text-2xl font-bold">{v}</div><div className="eyebrow">{l}</div></div>))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={!!progress || !pending.length} onClick={() => run(pending.slice(0, 1).map((r) => r.id))}><Play size={14} /> Next race</button>
          <button className="btn" disabled={!!progress || !pending.length} onClick={() => run(pending.slice(0, 5).map((r) => r.id))}><Play size={14} /> Next 5 races</button>
          <button className="btn btn-primary" disabled={!!progress || !pending.length} onClick={() => run(pending.map((r) => r.id))}><Dices size={14} /> Simulate to season finale</button>
          <button className="btn" disabled={!!progress} onClick={() => confirm("Re-simulate every race? Existing results will be replaced.") && run(all.map((r) => r.id))}><RotateCcw size={14} /> Simulate entire season</button>
        </div>
        {progress && (
          <div className="panel p-3">
            <div className="mb-2 flex justify-between text-sm"><span>Simulating {progress.name} GP…</span><span className="num">{progress.done + 1} / {progress.total}</span></div>
            <div className="h-1.5 bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${((progress.done + 1) / progress.total) * 100}%` }} /></div>
          </div>
        )}
        {summary && champ && (
          <div className="panel space-y-3 p-4">
            <div className="eyebrow">Season summary</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><div className="eyebrow">Drivers' {stats.completed === stats.total ? "champion" : "leader"}</div><div className="font-display text-3xl font-bold uppercase text-gold">{name(champ.id)}</div><div className="num text-sm">{champ.points} pts · {champ.wins} wins</div></div>
              <div><div className="eyebrow">Constructors' {stats.completed === stats.total ? "champion" : "leader"}</div><div className="font-display text-3xl font-bold uppercase">{teams[cons?.id]?.constructor ?? "—"}</div><div className="num text-sm">{cons?.points} pts</div></div>
            </div>
            <div className="num grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {([["Most wins", "wins"], ["Most podiums", "podiums"], ["Most poles", "poles"], ["Most fastest laps", "fl"]] as const).map(([l, k]) => { const d = top(k); return <div key={k}><div className="eyebrow">{l}</div>{name(d?.id)} ({d?.[k] ?? 0})</div>; })}
            </div>
            <p className="text-sm text-muted-foreground">
              After {stats.completed} of {stats.total} races, {name(champ.id)} leads with {champ.points} points
              {stats.driverStandings[1] ? `, ${champ.points - stats.driverStandings[1].points} ahead of ${name(stats.driverStandings[1].id)}` : ""}.
              {" "}{teams[cons?.id]?.constructor} top the constructors' table on {cons?.points} points. {name(top("wins")?.id)} took the most victories ({top("wins")?.wins}),
              while {Object.values(stats.drivers).reduce((a, d) => a + d.dnf, 0)} retirements were recorded across the season.
            </p>
          </div>
        )}
        <div>
          <h2 className="eyebrow mb-2">Standings</h2>
          <div className="panel overflow-x-auto"><table className="data-table">
            <thead><tr><th>Pos</th><th>Driver</th><th className="r">Pts</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Poles</th><th className="r">FL</th><th className="r">DNF</th></tr></thead>
            <tbody>{stats.driverStandings.map((d, i) => (
              <tr key={d.id}><td className="num">{i + 1}</td><td><DriverLink seasonId={season.id} driverId={d.id} /></td><td className="r num font-bold">{d.points}</td><td className="r num">{d.wins}</td><td className="r num">{d.podiums}</td><td className="r num">{d.poles}</td><td className="r num">{d.fl}</td><td className="r num">{d.dnf}</td></tr>))}</tbody>
          </table></div>
        </div>
      </div>
    </div>
  );
}

function Num({ v, on }: { v: number; on: (n: number) => void }) {
  return <span className="inline-flex items-center gap-1.5"><input type="range" aria-label="Rating" className="w-20 accent-primary" min={0} max={100} value={Math.round(v)} onChange={(e) => on(+e.target.value)} /><span className="num w-6 text-right">{Math.round(v)}</span></span>;
}

function TeamRatings({ season }: { season: Season }) {
  const teams = useStudio((s) => s.teams);
  const ids = seasonTeamIds(season);
  return (
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>Team</th><th>Preset</th>{TEAM_RATING_KEYS.map(([, l]) => <th key={l} className="r text-[0.65rem]">{l}</th>)}</tr></thead>
      <tbody>{ids.map((id) => { const r = teamR(season, id); return (
        <tr key={id}><td className="whitespace-nowrap"><TeamLink seasonId={season.id} teamId={id} /></td>
          <td><select className="field py-0 text-xs" value="" onChange={(e) => e.target.value && save(season.id, (s) => { ensureRatings(s).teams[id] = teamPreset(e.target.value); })}>
            <option value="">Apply…</option>{TIER_NAMES.map((t) => <option key={t}>{t}</option>)}</select></td>
          {TEAM_RATING_KEYS.map(([k]) => <td key={k} className="r"><Num v={r[k]} on={(n) => save(season.id, (s) => { const R = ensureRatings(s); R.teams[id] = { ...teamR(s, id), [k]: n }; })} /></td>)}
        </tr>); })}</tbody>
    </table>{!ids.length && <Empty>No teams in this season.</Empty>}<p className="p-3 text-xs text-muted-foreground">{teams ? "Presets fill in numbers you can then edit. Ratings apply to this season only." : ""}</p></div>
  );
}

function DriverRatings({ season }: { season: Season }) {
  return (
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>Driver</th><th>Form</th>{DRIVER_RATING_KEYS.map(([, l]) => <th key={l} className="r text-[0.65rem]">{l}</th>)}</tr></thead>
      <tbody>{season.entries.map((e) => { const id = e.driverId; const r = driverR(season, id); const f = season.ratings?.form[id] ?? 0; return (
        <tr key={id}><td className="whitespace-nowrap"><DriverLink seasonId={season.id} driverId={id} /></td>
          <td><select className="field py-0 text-xs" value={f} onChange={(ev) => save(season.id, (s) => { ensureRatings(s).form[id] = +ev.target.value; })}>{FORMS.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select></td>
          {DRIVER_RATING_KEYS.map(([k]) => <td key={k} className="r"><Num v={r[k]} on={(n) => save(season.id, (s) => { const R = ensureRatings(s); R.drivers[id] = { ...driverR(s, id), [k]: n }; })} /></td>)}
        </tr>); })}</tbody>
    </table><p className="p-3 text-xs text-muted-foreground">Form slightly shifts pace; it never decides results on its own. Mistake rate: higher = more errors.</p></div>
  );
}

function Upgrades({ season }: { season: Season }) {
  const teams = useStudio((s) => s.teams);
  const drivers = useStudio((s) => s.drivers);
  const ids = seasonTeamIds(season);
  const [f, setF] = useState({ teamId: ids[0] ?? "", round: 2, name: "Floor upgrade", qualiPace: 1, racePace: 1, preset: "custom", priority: "team" as "team" | "driver1" });
  const ups = [...(season.upgrades ?? [])].sort((a, b) => a.round - b.round);
  const last = Math.max(1, season.races.length);
  const pickPreset = (id: string) => {
    const p = RD_PRESETS.find((x) => x.id === id);
    setF(p && p.id !== "custom" ? { ...f, preset: id, name: p.label, qualiPace: p.qualiPace, racePace: p.racePace } : { ...f, preset: "custom" });
  };
  const first = lineup(season, f.round).find((x) => x.teamId === f.teamId)?.driverId;
  const next = Math.min(last, season.races.filter(isRaceDone).length + 1);
  const table = developmentHierarchy(season, next);
  const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;
  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!season.autoDevelopment} onChange={(e) => save(season.id, (s) => { s.autoDevelopment = e.target.checked; })} />
        Automatic development (teams improve each round based on development rate and upgrade potential)</label>
      <div className="panel flex flex-wrap items-end gap-2 p-3 text-sm">
        <select className="field" aria-label="Team" value={f.teamId} onChange={(e) => setF({ ...f, teamId: e.target.value })}>{ids.map((id) => <option key={id} value={id}>{teams[id]?.constructor}</option>)}</select>
        <label className="grid gap-1 text-xs">R&amp;D package
          <select className="field w-56" value={f.preset} onChange={(e) => pickPreset(e.target.value)}>{RD_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="grid gap-1 text-xs">Round<input className="field num w-16" type="number" min={1} max={last} value={f.round} onChange={(e) => setF({ ...f, round: +e.target.value })} /></label>
        <label className="grid gap-1 text-xs">Upgrade<input className="field w-44" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, preset: "custom" })} /></label>
        <label className="grid gap-1 text-xs">Quali +<input className="field num w-16" type="number" step={0.1} value={f.qualiPace} onChange={(e) => setF({ ...f, qualiPace: +e.target.value, preset: "custom" })} /></label>
        <label className="grid gap-1 text-xs">Race +<input className="field num w-16" type="number" step={0.1} value={f.racePace} onChange={(e) => setF({ ...f, racePace: +e.target.value, preset: "custom" })} /></label>
        <label className="grid gap-1 text-xs">Driver priority
          <select className="field w-60" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as "team" | "driver1" })}>
            <option value="team">Both cars (Team-wide)</option>
            <option value="driver1">Driver 1 priority (exclusive for {UPGRADE_PRIORITY_ROUNDS} rounds)</option>
          </select></label>
        <button className="btn btn-primary" disabled={!f.teamId} onClick={() => save(season.id, (s) => { (s.upgrades ??= []).push(...buildUpgrades(s, f, uid)); })}><Plus size={14} /> Add upgrade</button>
        {f.priority === "driver1" && <p className="basis-full text-xs text-muted-foreground">{first ? `${drivers[first]?.name ?? first} gets it at round ${f.round}; the teammate follows at round ${f.round + UPGRADE_PRIORITY_ROUNDS}.` : "No driver is signed for this team in that round, so the part will be team-wide."}</p>}
      </div>
      {!ups.length ? <Empty>No upgrades yet.</Empty> : (
        <div className="panel overflow-x-auto"><table className="data-table">
          <thead><tr><th>Rd</th><th>Team</th><th>Upgrade</th><th>Race pace</th><th>Qualifying</th><th /></tr></thead>
          <tbody>{ups.map((u) => { const before = teamAt({ ...season, upgrades: ups.filter((x) => x.id !== u.id && x.round <= u.round), autoDevelopment: false }, u.teamId, u.round); return (
            <tr key={u.id}><td className="num">{pad2(u.round)} {season.races[u.round - 1] && <Flag code={season.races[u.round - 1].country} />}</td><td><TeamLink seasonId={season.id} teamId={u.teamId} /></td><td>{u.name}</td>
              <td className="num">{Math.round(before.racePace)} → {Math.round(before.racePace + u.racePace)}</td><td className="num">{Math.round(before.qualiPace)} → {Math.round(before.qualiPace + u.qualiPace)}</td>
              <td className="r"><button className="btn btn-ghost btn-sm" onClick={() => save(season.id, (s) => { s.upgrades = (s.upgrades ?? []).filter((x) => x.id !== u.id); })}><Trash2 size={12} /></button></td></tr>); })}</tbody>
        </table></div>
      )}
      <div>
        <h2 className="eyebrow mb-2">In-season development hierarchy · going into round {next}</h2>
        <div className="panel overflow-x-auto"><table className="data-table" aria-label="Development hierarchy">
          <thead><tr><th>#</th><th>Team</th><th className="r">Baseline pace (Round 1)</th><th className="r">Upgrades</th><th className="r">Current pace</th><th className="r">Net gain</th></tr></thead>
          <tbody>{table.map((r) => (
            <tr key={r.teamId}>
              <td className="num">{r.rank}{r.rank !== r.baselineRank && <span className={`ml-1 text-xs ${r.rank < r.baselineRank ? "text-emerald-400" : "text-destructive"}`}>{r.rank < r.baselineRank ? "↑" : "↓"}{Math.abs(r.baselineRank - r.rank)}</span>}</td>
              <td><TeamLink seasonId={season.id} teamId={r.teamId} /></td>
              <td className="r num">{r.baseline.toFixed(1)}</td><td className="r num">{r.upgrades}</td><td className="r num">{r.current.toFixed(1)}</td>
              <td className={`r num ${r.gain > 0.05 ? "text-emerald-400" : r.gain < -0.05 ? "text-destructive" : ""}`}>{signed(r.gain)} pts</td>
            </tr>))}</tbody>
        </table></div>
      </div>
    </div>
  );
}
