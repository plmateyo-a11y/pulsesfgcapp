import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSeasonData } from "@/lib/f1/hooks";
import { PageTitle } from "@/components/f1/bits";
import { lineup } from "@/lib/f1/compute";
import { ensureRatings, teamR } from "@/lib/f1/sim";
import { uid } from "@/lib/f1/format";
import type { Season } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/career")({
  head: () => ({
    meta: [
      { title: "Manager career — F1 Season Studio" },
      { name: "description", content: "Run a team: develop the car, change engines and sign drivers." },
      { property: "og:title", content: "Manager career — F1 Season Studio" },
      { property: "og:description", content: "Run a team: develop the car, change engines and sign drivers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Career,
});

const START_BUDGET = 60;
const PACKAGES = [
  { name: "Minor aero update", cost: 6, q: 1, r: 1 },
  { name: "Floor & sidepods package", cost: 14, q: 2, r: 3 },
  { name: "Major B-spec car", cost: 30, q: 5, r: 5 },
];
const ENGINES: Record<string, { straight: number; reliability: number }> = {
  Mercedes: { straight: 4, reliability: 3 }, Ferrari: { straight: 4, reliability: 0 }, Honda: { straight: 3, reliability: 2 },
  "Red Bull Ford": { straight: 2, reliability: 1 }, Audi: { straight: 1, reliability: -1 }, Renault: { straight: 0, reliability: 1 },
};
const ENGINE_COST = 15;
const SIGN_COST = 8;

function Career() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const [pick, setPick] = useState("");
  const [sign, setSign] = useState("");
  const [replace, setReplace] = useState("");
  if (!season || !stats) return null;
  const c = season.career;
  const teamIds = stats.teamStandings.map((t) => t.id);

  if (!c) return (
    <div>
      <PageTitle>Manager career</PageTitle>
      <div className="panel grid max-w-md gap-3 p-4 text-sm">
        <p className="text-muted-foreground">Pick a team to manage. You earn prize money from points and race starts, and spend it on car upgrades, engine deals and driver signings. Use the Simulation tab to race.</p>
        <select className="field" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose team…</option>
          {teamIds.map((id) => <option key={id} value={id}>{teams[id]?.name}</option>)}
        </select>
        <button className="btn btn-primary justify-center" disabled={!pick} onClick={() => update((s) => { s.career = { teamId: pick, spent: 0, log: [`Took charge of ${teams[pick]?.name}`] }; })}>Start career</button>
      </div>
    </div>
  );

  const tid = c.teamId;
  const team = teams[tid];
  const nextRound = Math.min(stats.completed + 1, season.races.length);
  const pts = stats.teams[tid]?.points ?? 0;
  const earned = stats.completed * 2 + pts * 0.5;
  const budget = START_BUDGET + earned - c.spent;
  const r = teamR(season, tid);
  const pos = stats.teamStandings.findIndex((t) => t.id === tid) + 1;
  const mine = lineup(season, nextRound).filter((x) => x.teamId === tid);
  const others = Object.values(drivers).filter((d) => !mine.some((m) => m.driverId === d.id)).sort((a, b) => a.name.localeCompare(b.name));
  const engine = c.engine ?? team?.engine ?? "—";

  const spend = (cost: number, msg: string, mut: (s: Season) => void) => {
    if (budget < cost) return alert("Not enough budget.");
    update((s) => { mut(s); s.career!.spent += cost; s.career!.log.unshift(`R${nextRound}: ${msg} (−$${cost}M)`); });
  };

  return (
    <div>
      <PageTitle actions={<button className="btn btn-sm btn-danger" onClick={() => confirm("End career? Changes stay in the season.") && update((s) => { delete s.career; })}>End career</button>}>Manager career — {team?.name}</PageTitle>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Budget", `$${budget.toFixed(1)}M`], ["Constructors", pos ? `P${pos}` : "—"], ["Points", pts], ["Engine", engine], ["Next round", nextRound]].map(([l, v]) => (
          <div key={l} className="panel p-3"><div className="eyebrow">{l}</div><div className="num text-xl">{v}</div></div>))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel grid gap-2 p-4 text-sm">
          <div className="eyebrow">Car development</div>
          <p className="text-xs text-muted-foreground">Quali {r.qualiPace} · Race {r.racePace} · Straight {r.straight} · Reliability {r.reliability}. Upgrades arrive at round {nextRound}.</p>
          {PACKAGES.map((p) => (
            <div key={p.name} className="flex items-center justify-between gap-2 border-t pt-2">
              <span>{p.name} <span className="text-muted-foreground">+{p.q} quali / +{p.r} race</span></span>
              <button className="btn btn-sm" onClick={() => spend(p.cost, p.name, (s) => { (s.upgrades ??= []).push({ id: uid(), teamId: tid, round: nextRound, name: p.name, qualiPace: p.q, racePace: p.r }); })}>${p.cost}M</button>
            </div>))}
          <div className="flex items-center justify-between gap-2 border-t pt-2">
            <span>Reliability programme <span className="text-muted-foreground">+3 reliability</span></span>
            <button className="btn btn-sm" onClick={() => spend(8, "Reliability programme", (s) => { const t = ensureRatings(s).teams; t[tid] = { ...teamR(s, tid), reliability: Math.min(100, teamR(s, tid).reliability + 3) }; })}>$8M</button>
          </div>
        </section>
        <section className="panel grid gap-2 p-4 text-sm">
          <div className="eyebrow">Engine supplier (${ENGINE_COST}M)</div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(ENGINES).map(([name, e]) => (
              <button key={name} disabled={name === engine} className={`btn btn-sm justify-between ${name === engine ? "btn-primary" : ""}`}
                onClick={() => spend(ENGINE_COST, `Switched to ${name} power`, (s) => {
                  const old = ENGINES[s.career!.engine ?? ""] ?? { straight: 0, reliability: 0 };
                  const t = teamR(s, tid);
                  ensureRatings(s).teams[tid] = { ...t, straight: t.straight - old.straight + e.straight, reliability: t.reliability - old.reliability + e.reliability };
                  s.career!.engine = name;
                })}>{name}<span className="text-xs opacity-70">spd {e.straight >= 0 ? "+" : ""}{e.straight} rel {e.reliability >= 0 ? "+" : ""}{e.reliability}</span></button>))}
          </div>
        </section>
        <section className="panel grid gap-2 p-4 text-sm">
          <div className="eyebrow">Driver lineup</div>
          {mine.map((m) => <div key={m.driverId} className="flex justify-between border-t pt-2"><span>{drivers[m.driverId]?.name}</span><span className="num">{stats.drivers[m.driverId]?.points ?? 0} pts</span></div>)}
          <div className="grid gap-2 border-t pt-2">
            <select className="field" value={sign} onChange={(e) => setSign(e.target.value)}><option value="">Sign driver…</option>{others.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <select className="field" value={replace} onChange={(e) => setReplace(e.target.value)}><option value="">Replacing… (optional)</option>{mine.map((m) => <option key={m.driverId} value={m.driverId}>{drivers[m.driverId]?.name}</option>)}</select>
            <button className="btn btn-sm justify-center" disabled={!sign} onClick={() => spend(SIGN_COST, `Signed ${drivers[sign]?.name}${replace ? `, released ${drivers[replace]?.name}` : ""}`, (s) => {
              const from = lineup(s, nextRound).find((x) => x.driverId === sign)?.teamId ?? null;
              if (!s.entries.some((e) => e.driverId === sign)) s.entries.push({ driverId: sign, teamId: null });
              s.transfers.push({ id: uid(), driverId: sign, fromTeamId: from, toTeamId: tid, effectiveRound: nextRound, fee: `$${SIGN_COST}M`, note: "Manager signing" });
              if (replace) s.transfers.push({ id: uid(), driverId: replace, fromTeamId: tid, toTeamId: from, effectiveRound: nextRound, fee: "", note: from ? "Swap" : "Released" });
              setSign(""); setReplace("");
            })}>Sign from round {nextRound} — ${SIGN_COST}M</button>
          </div>
        </section>
        <section className="panel grid content-start gap-1 p-4 text-sm">
          <div className="eyebrow">Career log</div>
          <p className="text-xs text-muted-foreground">Income: $2M per race + $0.5M per point.</p>
          {c.log.slice(0, 15).map((l, i) => <div key={i} className="border-t pt-1 text-xs">{l}</div>)}
        </section>
      </div>
    </div>
  );
}
