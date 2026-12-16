import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dices, FlaskConical, GitBranch, Loader2, Play, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Flag, TeamLink } from "./bits";
import { useStudio } from "@/lib/f1/store";
import { LAB_MODES, forkLab, labRows, runLab, type LabAttempt, type LabMode } from "@/lib/f1/lab";
import { lineup, resultPoints } from "@/lib/f1/compute";
import { uid } from "@/lib/f1/format";
import type { Conditions, SimSettings } from "@/lib/f1/sim";
import type { Season } from "@/lib/f1/types";

export function RaceLab({ season, settings }: { season: Season; settings: SimSettings }) {
  const drivers = useStudio((s) => s.drivers);
  const navigate = useNavigate();
  const races = season.races.filter((r) => r.status !== "cancelled");
  const [raceId, setRaceId] = useState(races[0]?.id ?? "");
  const [mode, setMode] = useState<LabMode>("equal");
  const [weather, setWeather] = useState<Conditions["weather"]>("dry");
  const [attempts, setAttempts] = useState<LabAttempt[]>([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const race = races.find((r) => r.id === raceId);
  const active = attempts.find((a) => a.id === selected) ?? attempts[attempts.length - 1];
  const rows = labRows(attempts);
  const canRun = race && lineup(season, season.races.indexOf(race) + 1).length > 0;
  const run = async (count: number) => {
    setError(""); setSaved(false);
    try {
      for (let i = 0; i < count; i++) {
        setBusy(count - i);
        await new Promise((resolve) => setTimeout(resolve, 30));
        const output = runLab(season, raceId, mode, weather, settings);
        if (!output) { setError("This round needs an entered lineup."); break; }
        const next = { ...output, id: uid() };
        setAttempts((prev) => [...prev, next]); setSelected(next.id);
      }
    } catch { setError("The experiment could not finish. Your season is unchanged."); }
    finally { setBusy(0); }
  };
  const labTeam = (driverId: string) => (race ? lineup(season, season.races.indexOf(race) + 1).find((x) => x.driverId === driverId)?.teamId : undefined);
  const reset = () => { setAttempts([]); setSelected(""); setSaved(false); };
  if (!race) return <p className="text-muted-foreground">No available races.</p>;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div><div className="eyebrow flex items-center gap-2 text-teal"><FlaskConical size={16} /> Experimental weekend</div><h2 className="font-display text-3xl font-bold uppercase">Race Lab</h2></div>
        <span className="text-sm text-ice">Original season untouched</span>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">Circuit<select aria-label="Lab circuit" className="field w-full" disabled={!!busy} value={raceId} onChange={(e) => { setRaceId(e.target.value); reset(); }}>{races.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.circuit}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Weather<select aria-label="Lab weather" className="field w-full" value={weather} disabled={!!busy} onChange={(e) => setWeather(e.target.value as Conditions["weather"])}><option value="dry">Dry</option><option value="wet">Wet</option><option value="mixed">Mixed</option></select></label>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Experiment rules">{LAB_MODES.map((m) => <Button key={m.id} disabled={!!busy} variant={mode === m.id ? "default" : "outline"} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.name}</Button>)}</div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!!busy || !canRun} onClick={() => run(1)}>{busy ? <Loader2 className="animate-spin" /> : <Play />} Run experiment</Button>
        <Button variant="outline" disabled={!!busy || !canRun} onClick={() => run(10)}><Dices /> Run 10 weekends</Button>
        <Button variant="ghost" size="icon" aria-label="Clear experiments" title="Clear experiments" disabled={!!busy || !attempts.length} onClick={reset}><Trash2 /></Button>
        <span className="num text-xs text-muted-foreground" role="status">{busy ? `${busy} remaining…` : `${attempts.length} experiments`}</span>
      </div>
      {!canRun && <p className="text-sm text-muted-foreground">No drivers entered for this round.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {attempts.length > 0 && <section>
        <h3 className="eyebrow mb-2">Experiment leaderboard · all rules & conditions</h3>
        <div className="panel overflow-x-auto"><table className="data-table"><thead><tr><th>Driver</th><th className="r">Win rate</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Avg. classified</th><th className="r">DNF</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td><Flag code={drivers[r.id]?.nationality ?? ""} /> {drivers[r.id]?.name ?? r.id}</td><td className="r"><div className="flex items-center justify-end gap-2"><progress className="comparison-bar comparison-a max-w-20" max={r.starts} value={r.wins} aria-label={`${drivers[r.id]?.name} win rate`} /><span className="num">{Math.round(r.wins / r.starts * 100)}%</span></div></td><td className="r num text-gold">{r.wins}</td><td className="r num">{r.podiums}</td><td className="r num">{(r.positionTotal / r.starts).toFixed(1)}</td><td className="r num text-destructive">{r.dnfs}</td></tr>)}</tbody></table></div>
      </section>}
      {active && <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="grid min-w-0 gap-1 text-sm">Weekend results<select aria-label="Experiment result" className="field max-w-full" value={active.id} onChange={(e) => { setSelected(e.target.value); setSaved(false); }}>{attempts.map((a, i) => <option key={a.id} value={a.id}>#{i + 1} · {LAB_MODES.find((m) => m.id === a.mode)?.name} · {a.weather} · {drivers[a.race.results[0]?.driverId]?.name ?? "No winner"}</option>)}</select></label>
          <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!!busy} onClick={() => { const copy = forkLab(season, active, uid()); useStudio.getState().addSeason(copy); setSaved(true); }}><GitBranch /> {saved ? "Season copy saved" : "Save as season copy"}</Button>{saved && <Button variant="ghost" onClick={() => navigate({ to: "/" })}>Season archive</Button>}</div>
        </div>
        <div className="text-xs text-muted-foreground">{active.safetyCars} safety cars · {active.race.circuit}</div>
        <div className="panel overflow-x-auto"><table className="data-table"><thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th className="r">Grid</th><th className="r">Time / reason</th><th className="r">Pts</th></tr></thead><tbody>{active.race.results.map((r, i) => <tr key={r.driverId}><td className={`num ${r.status !== "FIN" ? "text-destructive" : i === 0 ? "text-gold" : ""}`}>{r.status === "FIN" ? i + 1 : r.status}</td><td>{drivers[r.driverId]?.name ?? r.driverId}</td><td>{labTeam(r.driverId) ? <TeamLink seasonId={season.id} teamId={labTeam(r.driverId)!} /> : "—"}</td><td className="r num">{r.grid}</td><td className="r num">{r.time}</td><td className="r num">{resultPoints(season.points, r, i)}</td></tr>)}</tbody></table></div>
      </section>}
    </div>
  );
}