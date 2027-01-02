import { headToHead, PRESS_QUESTIONS, RD_COST, RD_PACKAGE, STATUS_LABEL, VOTE_WEIGHT, answerPress, ensureDepth, salaryM, tdRecommendation, type PressEffects } from "@/lib/f1/careerDepth";
import { lineup } from "@/lib/f1/compute";
import type { Driver, RdFocus, Season, Team } from "@/lib/f1/types";

type Update = (fn: (s: Season) => void) => void;
const FOCUSES: RdFocus[] = ["aero", "engine", "reliability"];

function Bar({ value, max = 100, color = "var(--primary)" }: { value: number; max?: number; color?: string }) {
  return <div className="h-1.5 w-full overflow-hidden rounded bg-muted"><div className="h-full" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} /></div>;
}

/** Hints shown under each press answer so the choice is a real trade-off rather than a guess. */
function hints(e: PressEffects) {
  const out: [string, boolean][] = [];
  if (e.teamMorale) out.push([`Team morale ${e.teamMorale > 0 ? "↑" : "↓"}`, e.teamMorale > 0]);
  if (e.interestTop > 2) out.push(["Rival interest ↑", true]);
  else if (e.interestTop < 0) out.push(["Rival interest ↓", false]);
  if (e.marketValue >= 2) out.push(["Market value ↑", true]);
  if (e.politics >= 0.03) out.push(["Lead-driver image ↑", true]);
  if (e.politics <= -0.04) out.push(["Lead-driver image ↓", false]);
  if (e.focus) out.push([`R&D → ${e.focus}`, true]);
  return out;
}

export function PressPanel({ season, update }: { season: Season; update: Update }) {
  const pending = season.driverMode?.press;
  const q = pending && PRESS_QUESTIONS[pending.questionId];
  if (!pending || !q) return null;
  return (
    <section className="panel grid content-start gap-3 p-4 text-sm lg:col-span-2" aria-label="Press conference">
      <div className="eyebrow">Press conference · after round {pending.ctx.round}</div>
      <p className="text-base font-semibold">“{q.prompt(pending.ctx)}”</p>
      <div className="grid gap-2 md:grid-cols-3">
        {q.answers.map((a) => (
          <button key={a.id} className="btn grid h-auto content-start gap-1 p-3 text-left" onClick={() => update((s) => { answerPress(s, a.id); })}>
            <span className="text-xs font-bold uppercase tracking-wider text-gold">{a.label}</span>
            <span className="whitespace-normal">{a.text}</span>
            <span className="mt-1 flex flex-wrap gap-1">{hints(a.effects).map(([t, good]) => <span key={t} className={`rounded px-1.5 py-0.5 text-[10px] ${good ? "bg-emerald-500/15 text-emerald-400" : "bg-destructive/15 text-destructive"}`}>{t}</span>)}</span>
          </button>))}
      </div>
    </section>
  );
}

export function StatusPanel({ season, teams, drivers }: { season: Season; teams: Record<string, Team>; drivers: Record<string, Driver> }) {
  const c = season.driverMode!;
  const d = ensureDepth(JSON.parse(JSON.stringify(c)));
  const h = headToHead(season, c.driverId);
  const rivals = Object.entries(d.interest).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <section className="panel grid content-start gap-3 p-4 text-sm">
      <div className="flex items-center justify-between"><div className="eyebrow">Teammate &amp; team status</div>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${d.status === "n1" ? "bg-gold text-black" : d.status === "n2" ? "bg-destructive/20 text-destructive" : "bg-muted"}`}>{STATUS_LABEL[d.status]}</span></div>
      {h.mateId ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-1 text-center">
          <div className="font-semibold">You</div><div />
          <div className="truncate font-semibold">{drivers[h.mateId]?.name.split(" ").pop() ?? "Teammate"}</div>
          <div className="num text-lg">{h.qualiWins}</div><div className="eyebrow">Qualifying</div><div className="num text-lg">{h.qualiLosses}</div>
          <div className="num text-lg">{h.raceWins}</div><div className="eyebrow">Race</div><div className="num text-lg">{h.raceLosses}</div>
          <div className="num text-lg">{h.points}</div><div className="eyebrow">Points</div><div className="num text-lg">{h.matePoints}</div>
        </div>
      ) : <p className="text-muted-foreground">No teammate to compare with yet.</p>}
      <p className="text-xs text-muted-foreground">{h.rounds < 3 ? "Status is decided after three races together." : d.status === "n1" ? "The garage backs you: new parts reach your car first and your R&D vote decides." : d.status === "n2" ? "Your teammate has priority on parts and the technical director often overrules your R&D vote." : "Neither driver has priority. Parts arrive together."}</p>
      <div className="grid gap-2 border-t pt-2">
        <div><div className="flex justify-between"><span className="eyebrow">Team morale</span><span className="num">{Math.round(d.teamMorale)}</span></div><Bar value={d.teamMorale} /></div>
        <div className="flex justify-between"><span className="eyebrow">Market value</span><span className="num">{Math.round(d.marketValue)} · ≈ €{salaryM(d.marketValue)}M / yr</span></div>
        <div className="eyebrow">Rival interest</div>
        {rivals.length ? rivals.map(([id, v]) => <div key={id}><div className="flex justify-between text-xs"><span>{teams[id]?.name ?? id}</span><span className="num">{Math.round(v)}</span></div><Bar value={v} color="var(--gold, #e5b800)" /></div>) : <p className="text-xs text-muted-foreground">No team is chasing you. Strong results and bold press answers draw attention.</p>}
      </div>
    </section>
  );
}

export function RdPanel({ season, update }: { season: Season; update: Update }) {
  const c = season.driverMode!;
  const d = ensureDepth(JSON.parse(JSON.stringify(c)));
  const round = Math.max(1, season.races.filter((r) => r.status === "completed").length);
  const teamId = lineup(season, round).find((x) => x.driverId === c.driverId)?.teamId;
  const td = teamId ? tdRecommendation(season, teamId, round) : null;
  const mine = (season.upgrades ?? []).filter((u, _, all) => u.teamId === teamId && (u.driverId === c.driverId || (!u.driverId && !all.some((x) => x.driverId === c.driverId && x.teamId === u.teamId && x.name === u.name)))).slice(-4).reverse();
  return (
    <section className="panel grid content-start gap-3 p-4 text-sm">
      <div className="flex items-center justify-between"><div className="eyebrow">Team R&amp;D · vote on the next package</div><span className="num text-xs text-muted-foreground">{d.rd.delivered} delivered</span></div>
      <div className="grid grid-cols-3 gap-1">
        {FOCUSES.map((f) => (
          <button key={f} className={`btn btn-sm justify-center ${d.rd.focus === f ? "btn-primary" : ""}`} aria-pressed={d.rd.focus === f} onClick={() => update((s) => { ensureDepth(s.driverMode!).rd.focus = f; })}>{RD_PACKAGE[f].label}</button>))}
      </div>
      {FOCUSES.map((f) => <div key={f}><div className="flex justify-between text-xs"><span>{RD_PACKAGE[f].label}</span><span className="num">{d.rd.progress[f].toFixed(1)} / {RD_COST}</span></div><Bar value={d.rd.progress[f]} max={RD_COST} /></div>)}
      <p className="text-xs text-muted-foreground">Last race: <span className="num">+{d.rd.lastTokens.toFixed(1)}</span> tokens. Your vote decides {Math.round(VOTE_WEIGHT[d.status] * 100)}% of the time as {STATUS_LABEL[d.status].toLowerCase()}{td ? `. The technical director would pick ${td}.` : "."}</p>
      <ul className="space-y-0.5 border-t pt-2 text-xs">
        {mine.length === 0 && <li className="text-muted-foreground">No packages yet. Aero adds downforce (Monaco, Hungary), engine adds straight-line speed (Monza, Spa).</li>}
        {mine.map((u) => <li key={u.id}>{u.name} · round {u.round}{u.driverId ? " · you first" : ""}</li>)}
      </ul>
    </section>
  );
}
