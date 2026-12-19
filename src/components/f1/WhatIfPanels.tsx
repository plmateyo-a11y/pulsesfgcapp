import { useMemo, useState } from "react";
import { Trash2, Undo2, Wrench } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { Flag } from "@/components/f1/bits";
import {
  CAUSE_LABEL, DNF_CAUSES, addEdit, clearRestores, fixDriverLuck, raceDrivers, restoreTarget, setRestorePlace, setRestored, toggleCause,
  type DnfRow, type LedgerRow, type LuckRow, type SystemRow, type Title, type TitleRace,
} from "@/lib/f1/whatif";
import { isRaceDone } from "@/lib/f1/compute";
import type { DnfCause, Scenario, Season } from "@/lib/f1/types";

type Edit = (mut: (x: Scenario) => void) => void;

const CAUSE_TONE: Record<DnfCause, string> = {
  mechanical: "bg-amber-500/15 text-amber-400", driver: "bg-rose-500/15 text-rose-400", collision: "bg-orange-500/15 text-orange-400", unknown: "bg-muted text-muted-foreground",
};
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-destructive" : "text-muted-foreground");

function useNames() {
  const drivers = useStudio((s) => s.drivers);
  return (id: string) => drivers[id]?.name ?? id;
}

// ------------------------------------------------------------------ summary cards

export interface Summary { realTitle: Title; baseTitle: Title; altTitle: Title; moved: number; winner: { id: string; delta: number } | null; loser: { id: string; delta: number } | null }

export function SummaryCards({ s }: { s: Summary }) {
  const name = useNames();
  const changed = s.altTitle.champion !== s.realTitle.champion;
  const Card = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => <div className="panel grid gap-1 p-3"><div className="eyebrow">{label}</div><div className="text-lg font-bold leading-tight">{children}</div>{hint && <div className="text-xs text-muted-foreground">{hint}</div>}</div>;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Scenario summary">
      <Card label="Champion" hint={changed ? `Real champion: ${name(s.realTitle.champion ?? "")}` : "Same as the real season"}>
        {name(s.altTitle.champion ?? "")} {changed && <span className="ml-1 rounded bg-gold px-1.5 py-0.5 align-middle text-[10px] font-black uppercase text-black">Changed</span>}
      </Card>
      <Card label="Title margin" hint={`Real season: ${s.realTitle.margin} pts`}><span className="num">{s.altTitle.margin} pts</span></Card>
      <Card label="Points moved by your changes" hint="Sum of every driver's gain against the unchanged season"><span className="num">{s.moved}</span></Card>
      <Card label="Biggest swing" hint="Against the unchanged season">
        {s.winner && s.winner.delta > 0 ? <span className="text-emerald-400">{name(s.winner.id)} {signed(s.winner.delta)}</span> : <span className="text-muted-foreground">—</span>}
        {s.loser && s.loser.delta < 0 && <div className="text-sm text-destructive">{name(s.loser.id)} {signed(s.loser.delta)}</div>}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ restore panel (sidebar)

export function RestorePanel({ sc, rows, edit }: { sc: Scenario; rows: DnfRow[]; edit: Edit }) {
  const count = (c: DnfCause) => rows.filter((r) => r.cause === c).length;
  const on = (c: DnfCause) => sc.noDnf || !!sc.restoreCauses?.includes(c);
  const restored = rows.filter((r) => restoreTarget(sc, r) != null).length;
  return (
    <div className="panel grid gap-2 p-3">
      <div className="eyebrow">Restore retirements ({restored}/{rows.length})</div>
      <p className="text-xs text-muted-foreground">Put cars back in the classification at the place they were running. Everyone behind moves down and the points are recalculated.</p>
      <div className="flex flex-wrap gap-1">
        {DNF_CAUSES.filter((c) => count(c) > 0).map((c) => (
          <button key={c} className={`btn btn-sm ${on(c) ? "btn-primary" : ""}`} aria-pressed={on(c)} onClick={() => edit((x) => { if (x.noDnf) { x.noDnf = false; x.restoreCauses = DNF_CAUSES.filter((k) => k !== c); } else toggleCause(x, c); })}>
            {CAUSE_LABEL[c]} <span className="num opacity-70">{count(c)}</span>
          </button>))}
      </div>
      <div className="flex gap-1">
        <button className="btn btn-sm flex-1 justify-center" onClick={() => edit((x) => { clearRestores(x); x.restoreCauses = DNF_CAUSES.filter((c) => count(c) > 0); })}>Perfect reliability</button>
        <button className="btn btn-sm btn-ghost flex-1 justify-center" onClick={() => edit(clearRestores)} disabled={!restored}>Clear</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the DNF ledger

export function LedgerTab({ season, sc, ledger, baseTitle, edit }: { season: Season; sc: Scenario; ledger: LedgerRow[]; baseTitle: Title; edit: Edit }) {
  const name = useNames();
  const [driver, setDriver] = useState(""), [cause, setCause] = useState<"" | DnfCause>("");
  const shown = ledger.filter((r) => (!driver || r.driverId === driver) && (!cause || r.cause === cause));
  const drivers = [...new Set(ledger.map((r) => r.driverId))].sort((a, b) => name(a).localeCompare(name(b)));
  const totalLost = shown.reduce((n, r) => n + r.ownGain, 0);
  if (!ledger.length) return <p className="text-sm text-muted-foreground">No retirements in this selection of races and drivers.</p>;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="field" aria-label="Driver filter" value={driver} onChange={(e) => setDriver(e.target.value)}><option value="">All drivers</option>{drivers.map((d) => <option key={d} value={d}>{name(d)}</option>)}</select>
        <select className="field" aria-label="Cause filter" value={cause} onChange={(e) => setCause(e.target.value as "" | DnfCause)}><option value="">All causes</option>{DNF_CAUSES.map((c) => <option key={c} value={c}>{CAUSE_LABEL[c]}</option>)}</select>
        <span className="text-muted-foreground">{shown.length} retirements · {totalLost} pts left on the table</span>
        <span className="ml-auto flex gap-1">
          <button className="btn btn-sm" onClick={() => edit((x) => shown.forEach((r) => setRestored(x, r, true)))}>Restore shown</button>
          <button className="btn btn-sm btn-ghost" onClick={() => edit((x) => shown.forEach((r) => setRestored(x, r, false)))}>Undo shown</button>
        </span>
      </div>
      <div className="panel overflow-x-auto">
        <table className="data-table w-full text-sm" aria-label="DNF ledger">
          <thead><tr><th>Rd</th><th>Driver</th><th>Cause</th><th className="r">Lap</th><th className="r">Running</th><th className="r">Gets back</th><th className="r">Costs rivals</th><th>Title effect</th><th>Restore</th><th>Finish</th></tr></thead>
          <tbody>
            {shown.map((r) => {
              const target = restoreTarget(sc, r), on = target != null, explicit = sc.restore?.[r.key] ?? 0;
              return (
                <tr key={r.key} className={on ? "bg-emerald-500/5" : ""}>
                  <td className="num"><Flag code={r.country} /> {String(r.round).padStart(2, "0")}{r.session === "sprint" && <span className="ml-1 rounded bg-muted px-1 text-[10px]">SPRINT</span>}</td>
                  <td className="font-semibold">{name(r.driverId)}</td>
                  <td><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${CAUSE_TONE[r.cause]}`} title={r.reason}>{r.reason}</span></td>
                  <td className="r num">{r.lap ?? "—"}</td>
                  <td className="r num">P{r.runPos}{r.posSource === "estimated" && <span className="ml-1 text-[10px] text-muted-foreground" title="Not recorded for this race: estimated from grid slot, distance covered and the driver's form">est.</span>}</td>
                  <td className={`r num ${tone(r.ownGain)}`}>{r.ownGain ? `+${r.ownGain}` : "0"}</td>
                  <td className={`r num ${r.othersLoss ? "text-destructive" : "text-muted-foreground"}`}>{r.othersLoss ? `−${r.othersLoss}` : "0"}</td>
                  <td className="text-xs">{r.flipsTitle ? <span className="rounded bg-gold px-1.5 py-0.5 font-black text-black">Title → {name(r.title.champion ?? "")}</span> : r.title.margin !== baseTitle.margin ? <span className="text-muted-foreground">margin {baseTitle.margin} → {r.title.margin}</span> : <span className="text-muted-foreground">—</span>}</td>
                  <td><input type="checkbox" aria-label={`Restore ${name(r.driverId)} round ${r.round}`} checked={on} onChange={() => edit((x) => setRestored(x, r, !on))} /></td>
                  <td>
                    <select className="field h-8 w-36 text-xs" aria-label={`Finishing place for ${name(r.driverId)} round ${r.round}`} disabled={!on} value={explicit} onChange={(e) => edit((x) => { const v = +e.target.value; if (v) setRestorePlace(x, r, v); else { delete x.restore?.[r.key]; setRestored(x, r, true); } })}>
                      <option value={0}>Where running (P{r.runPos})</option>
                      {Array.from({ length: r.finishers + 1 }, (_, i) => <option key={i} value={i + 1}>P{i + 1}</option>)}
                    </select>
                  </td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">“Gets back” and “Costs rivals” are measured for each retirement on its own against {season.races.filter(isRaceDone).length} race results, using this scenario's points system. Restoring several at once can add up to more or less because they share a classification.</p>
    </div>
  );
}

// ------------------------------------------------------------------ luck

export function LuckTab({ luck, rows, sc, edit }: { luck: LuckRow[]; rows: DnfRow[]; sc: Scenario; edit: Edit }) {
  const name = useNames();
  const sorted = [...luck].sort((a, b) => a.net - b.net || b.dnfs - a.dnfs);
  const maxAbs = Math.max(1, ...luck.map((l) => Math.abs(l.net)));
  const unlucky = sorted[0], lucky = sorted[sorted.length - 1];
  return (
    <div className="grid gap-3">
      {unlucky && lucky && <p className="text-sm text-muted-foreground">Unluckiest: <b className="text-foreground">{name(unlucky.driverId)}</b> <span className={tone(unlucky.net)}>{signed(unlucky.net)} pts</span> · Luckiest: <b className="text-foreground">{name(lucky.driverId)}</b> <span className={tone(lucky.net)}>{signed(lucky.net)} pts</span></p>}
      <div className="panel overflow-x-auto">
        <table className="data-table w-full text-sm" aria-label="Luck by driver">
          <thead><tr><th>Driver</th><th>DNFs</th><th className="r">Points</th><th className="r">Lost to own DNFs</th><th className="r">Inherited</th><th className="w-40">Net luck</th><th className="r">If nobody retired</th><th /></tr></thead>
          <tbody>
            {sorted.map((l) => {
              const mine = rows.filter((r) => r.driverId === l.driverId);
              const fixed = mine.length > 0 && mine.every((r) => restoreTarget(sc, r) != null);
              return (
                <tr key={l.driverId}>
                  <td className="font-semibold">{name(l.driverId)}</td>
                  <td className="text-xs">{l.dnfs ? DNF_CAUSES.filter((c) => l.byCause[c]).map((c) => <span key={c} className={`mr-1 rounded px-1.5 py-0.5 font-bold ${CAUSE_TONE[c]}`}>{l.byCause[c]} {CAUSE_LABEL[c].toLowerCase()}</span>) : <span className="text-muted-foreground">none</span>}</td>
                  <td className="r num">{l.actual}</td>
                  <td className={`r num ${l.lost ? "text-destructive" : "text-muted-foreground"}`}>{l.lost ? `−${l.lost}` : "0"}</td>
                  <td className={`r num ${l.inherited ? "text-emerald-400" : "text-muted-foreground"}`}>{l.inherited ? `+${l.inherited}` : "0"}</td>
                  <td><div className="flex items-center gap-2"><div className="relative h-2 flex-1 rounded bg-muted"><div className="absolute top-0 h-2 w-px bg-foreground/40" style={{ left: "50%" }} /><div className={`absolute top-0 h-2 rounded ${l.net >= 0 ? "bg-emerald-400" : "bg-destructive"}`} style={{ left: l.net >= 0 ? "50%" : `${50 - (Math.abs(l.net) / maxAbs) * 50}%`, width: `${(Math.abs(l.net) / maxAbs) * 50}%` }} /></div><span className={`num w-10 text-right ${tone(l.net)}`}>{signed(l.net)}</span></div></td>
                  <td className="r num text-muted-foreground">{l.perfect}</td>
                  <td className="r">{mine.length > 0 && (fixed
                    ? <button className="btn btn-sm btn-ghost" onClick={() => edit((x) => mine.forEach((r) => setRestored(x, r, false)))}><Undo2 size={12} /> Undo</button>
                    : <button className="btn btn-sm" onClick={() => edit((x) => fixDriverLuck(x, rows, l.driverId))}><Wrench size={12} /> Fix luck</button>)}</td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Net luck = points a driver inherited from other people's retirements minus points his own retirements cost him. “Fix luck” restores all of his retirements at the place he was running.</p>
    </div>
  );
}

// ------------------------------------------------------------------ hand-made edits

export function EditsTab({ season, sc, edit }: { season: Season; sc: Scenario; edit: Edit }) {
  const name = useNames();
  const races = season.races.filter(isRaceDone);
  const [raceId, setRaceId] = useState(races[0]?.id ?? "");
  const race = races.find((r) => r.id === raceId) ?? races[0];
  const ids = useMemo(() => (race ? raceDrivers(race) : []), [race]);
  const [driverId, setDriverId] = useState(""), [kind, setKind] = useState<"finish" | "retire">("finish"), [pos, setPos] = useState(1);
  const who = ids.includes(driverId) ? driverId : ids[0] ?? "";
  if (!race) return <p className="text-sm text-muted-foreground">Finish a race to edit its result.</p>;
  const cur = race.results.findIndex((r) => r.driverId === who);
  return (
    <div className="grid gap-3">
      <div className="panel flex flex-wrap items-end gap-2 p-3 text-sm">
        <label className="grid gap-1 text-xs">Race<select className="field" value={race.id} onChange={(e) => setRaceId(e.target.value)}>{races.map((r) => <option key={r.id} value={r.id}>{String(season.races.indexOf(r) + 1).padStart(2, "0")} · {r.name}</option>)}</select></label>
        <label className="grid gap-1 text-xs">Driver<select className="field" value={who} onChange={(e) => setDriverId(e.target.value)}>{ids.map((d, i) => <option key={d} value={d}>{name(d)} (now {race.results[i].status === "FIN" ? `P${i + 1}` : "DNF"})</option>)}</select></label>
        <label className="grid gap-1 text-xs">What if he…<select className="field" value={kind} onChange={(e) => setKind(e.target.value as "finish" | "retire")}><option value="finish">Finished in place…</option><option value="retire">Retired</option></select></label>
        {kind === "finish" && <label className="grid gap-1 text-xs">Place<input className="field num w-20" type="number" min={1} max={race.results.length} value={pos} onChange={(e) => setPos(Math.max(1, +e.target.value || 1))} /></label>}
        <button className="btn btn-primary" disabled={!who || cur < 0} onClick={() => edit((x) => addEdit(x, { raceId: race.id, driverId: who, kind, position: kind === "finish" ? pos : undefined }))}>Add change</button>
      </div>
      {!(sc.edits ?? []).length ? <p className="text-sm text-muted-foreground">No hand-made changes yet. Try “what if he had won here?”. Everyone behind moves down a place. Changes take priority over restored retirements.</p> : (
        <div className="panel overflow-x-auto"><table className="data-table w-full text-sm" aria-label="Result edits">
          <thead><tr><th>Race</th><th>Driver</th><th>Change</th><th /></tr></thead>
          <tbody>{(sc.edits ?? []).map((e) => { const r = season.races.find((x) => x.id === e.raceId); return (
            <tr key={e.id}><td className="num">{r ? <><Flag code={r.country} /> {String(season.races.indexOf(r) + 1).padStart(2, "0")}</> : "—"}</td><td>{name(e.driverId)}</td><td>{e.kind === "retire" ? "Retires" : `Finishes P${e.position}`}</td>
              <td className="r"><button className="btn btn-ghost btn-sm" aria-label="Remove change" onClick={() => edit((x) => { x.edits = (x.edits ?? []).filter((y) => y.id !== e.id); })}><Trash2 size={12} /></button></td></tr>); })}</tbody>
        </table></div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ points systems

export function SystemsTab({ rows, current, edit }: { rows: SystemRow[]; current: string; edit: Edit }) {
  const name = useNames();
  const champs = new Set(rows.map((r) => r.champion));
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">{champs.size === 1 ? "The same driver wins the title under every points system." : `${champs.size} different drivers would be champion depending on the points system.`} Other rules in this scenario still apply.</p>
      <div className="panel overflow-x-auto"><table className="data-table w-full text-sm" aria-label="Champion by points system">
        <thead><tr><th>Points system</th><th>Champion</th><th className="r">Margin</th><th /></tr></thead>
        <tbody>{rows.map((r) => { const key = r.name === "Season's own" ? "" : r.name; const active = key === current; return (
          <tr key={r.name} className={active ? "bg-primary/10" : ""}><td className="font-semibold">{r.name}</td><td>{name(r.champion ?? "")}{r.champion !== rows[0].champion && <span className="ml-2 rounded bg-gold px-1.5 py-0.5 text-[10px] font-black uppercase text-black">Different</span>}</td><td className="r num">{r.margin}</td>
            <td className="r"><button className="btn btn-sm btn-ghost" disabled={active} onClick={() => edit((x) => { x.preset = key; })}>{active ? "In use" : "Use"}</button></td></tr>); })}</tbody>
      </table></div>
    </div>
  );
}

// ------------------------------------------------------------------ the title race

const LINE = ["#e8002d", "#38bdf8", "#facc15", "#a78bfa"];

export function TitleRaceTab({ race }: { race: TitleRace }) {
  const name = useNames();
  const n = race.rounds.length;
  if (!n) return <p className="text-sm text-muted-foreground">Finish a race to see the title fight.</p>;
  const W = 760, H = 300, L = 40, R = 14, T = 12, B = 26;
  const max = Math.max(1, ...race.contenders.flatMap((id) => [...race.real[id], ...race.alt[id]]));
  const x = (i: number) => L + (n === 1 ? (W - L - R) / 2 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = n - 1, lead = (arr: (string | null)[]) => arr[last];
  const gap = (series: Record<string, number[]>) => { const f = race.contenders.map((id) => ({ id, p: series[id][last] })).sort((a, b) => b.p - a.p); return { leader: f[0]?.id, by: f[0] && f[1] ? f[0].p - f[1].p : 0 }; };
  const a = gap(race.alt), r = gap(race.real);
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        After round {race.rounds[last].round}: <b className="text-foreground">{name(lead(race.altLeader) ?? "")}</b> leads the scenario by {a.by} pts (real season: <b className="text-foreground">{name(lead(race.realLeader) ?? "")}</b> by {r.by}).{" "}
        {race.divergent.length === 0 ? "The championship leader is the same after every round." : `The scenario has a different leader after ${race.divergent.length} of ${n} rounds.`}
        {race.leadChanges.length > 0 && ` The scenario's lead changes hands after round${race.leadChanges.length > 1 ? "s" : ""} ${race.leadChanges.join(", ")}${race.divergent.length === 0 ? " (the same happened in the real season)" : ""}.`}
      </p>
      <div className="panel overflow-x-auto p-3">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[560px] w-full" role="img" aria-label="Championship points after each round, real season dashed and scenario solid">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" opacity={0.12} /><text x={L - 6} y={y(max * f) + 3} textAnchor="end" fontSize={9} fill="currentColor" opacity={0.6}>{Math.round(max * f)}</text></g>)}
          {race.divergent.map((rd) => { const i = race.rounds.findIndex((q) => q.round === rd); return <rect key={rd} x={x(i) - (W - L - R) / Math.max(1, n - 1) / 2} y={T} width={(W - L - R) / Math.max(1, n - 1)} height={H - T - B} fill="#facc15" opacity={0.06} />; })}
          {race.rounds.map((q, i) => (n <= 14 || i % 2 === 0) && <text key={q.round} x={x(i)} y={H - 8} textAnchor="middle" fontSize={9} fill="currentColor" opacity={0.6}>{q.round}</text>)}
          {race.contenders.map((id, k) => <g key={id}><path d={path(race.real[id])} fill="none" stroke={LINE[k % LINE.length]} strokeWidth={1.5} strokeDasharray="4 3" opacity={0.7} /><path d={path(race.alt[id])} fill="none" stroke={LINE[k % LINE.length]} strokeWidth={2.4} /></g>)}
        </svg>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {race.contenders.map((id, k) => <span key={id} className="inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4" style={{ background: LINE[k % LINE.length] }} />{name(id)} <span className="num text-muted-foreground">{race.alt[id][last]} (real {race.real[id][last]})</span></span>)}
          <span className="text-muted-foreground">Solid = scenario · dashed = real season · shaded = a different leader</span>
        </div>
      </div>
      <div className="panel overflow-x-auto"><table className="data-table w-full text-sm" aria-label="Leader after each round">
        <thead><tr><th>Round</th><th>Real leader</th><th>Scenario leader</th></tr></thead>
        <tbody>{race.rounds.map((q, i) => <tr key={q.round} className={race.altLeader[i] !== race.realLeader[i] ? "bg-gold/10" : ""}><td className="num">{String(q.round).padStart(2, "0")} · {q.name}</td><td>{name(race.realLeader[i] ?? "")}</td><td className="font-semibold">{name(race.altLeader[i] ?? "")}{race.leadChanges.includes(q.round) && <span className="ml-2 text-[10px] font-black uppercase text-gold">Lead changes</span>}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
