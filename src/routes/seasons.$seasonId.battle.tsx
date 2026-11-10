import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { PageTitle, Empty, Flag } from "@/components/f1/bits";
import { computeSeason, isRaceDone, teamOf } from "@/lib/f1/compute";
import type { Season } from "@/lib/f1/types";
import { roundMomentum } from "@/lib/f1/momentum";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/seasons/$seasonId/battle")({
  head: () => ({
    meta: [
      { title: "Championship battle — F1 Season Studio" },
      { name: "description", content: "Points progression, title gaps, clinch scenarios, head-to-heads and a round-by-round replay." },
      { property: "og:title", content: "Championship battle — F1 Season Studio" },
      { property: "og:description", content: "Track how the championship changes after every race." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Battle,
});

type Row = { id: string; points: number };
interface Snap { round: number; raceId: string; name: string; country: string; drivers: Row[]; teams: Row[] }

function snapshots(season: Season): Snap[] {
  const out: Snap[] = [];
  season.races.forEach((race, i) => {
    if (!isRaceDone(race)) return;
    const c = structuredClone(season);
    c.races.forEach((r, j) => { if (j > i) { r.results = []; r.sprintResults = []; } });
    const st = computeSeason(c);
    out.push({
      round: i + 1, raceId: race.id, name: race.name, country: race.country,
      drivers: st.driverStandings.map((d) => ({ id: d.id, points: d.points })),
      teams: st.teamStandings.map((t) => ({ id: t.id, points: t.points })),
    });
  });
  return out;
}

/** Max points a single driver can still score after round index `afterIdx` (0-based race index). */
function remainingMax(season: Season, afterIdx: number) {
  const p = season.points;
  return season.races.slice(afterIdx + 1).filter((r) => r.status !== "cancelled")
    .reduce((s, r) => s + (p.race[0] ?? 0) + (p.fastestLap ?? 0) + (p.pole ?? 0) + (r.sprint ? p.sprint[0] ?? 0 : 0), 0);
}

function Battle() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  const snaps = useMemo(() => (season ? snapshots(season) : []), [season]);
  const [kind, setKind] = useState<"drivers" | "teams">("drivers");
  const [top, setTop] = useState(6);
  const [at, setAt] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const idx = at ?? snaps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setAt((x) => {
      const n = (x ?? -1) + 1;
      if (n >= snaps.length - 1) { setPlaying(false); return snaps.length - 1; }
      return n;
    }), 1100);
    return () => clearInterval(t);
  }, [playing, snaps.length]);

  if (!season || !stats) return null;
  if (!snaps.length) return <div><PageTitle>Championship battle</PageTitle><Empty>No completed races yet. Enter or simulate results to see the title fight unfold.</Empty></div>;

  const snap = snaps[Math.max(0, Math.min(idx, snaps.length - 1))];
  const story = roundMomentum(season, snap.round);
  const prev = snaps[idx - 1];
  const final = snaps[snaps.length - 1];
  const rows = kind === "drivers" ? snap.drivers : snap.teams;
  const prevRows = prev ? (kind === "drivers" ? prev.drivers : prev.teams) : null;
  const nameOf = (id: string) => (kind === "drivers" ? drivers[id]?.name : teams[id]?.constructor) ?? "?";
  const colorOf = (id: string, round: number) => (kind === "drivers" ? teams[teamOf(season, id, round) ?? ""]?.color : teams[id]?.color) ?? "var(--muted-foreground)";
  const chartIds = (kind === "drivers" ? final.drivers : final.teams).slice(0, top).map((r) => r.id);
  const maxPts = Math.max(1, ...(kind === "drivers" ? final.drivers : final.teams).map((r) => r.points));

  // clinch
  let clinch: Snap | null = null;
  for (const s of snaps) {
    const [p1, p2] = s.drivers;
    if (p1 && p1.points - (p2?.points ?? 0) > remainingMax(season, s.round - 1)) { clinch = s; break; }
  }
  const rem = remainingMax(season, snap.round - 1);
  const leader = rows[0];
  const alive = rows.filter((r) => r.points + rem * (kind === "teams" ? 2 : 1) >= leader.points);

  // chart geometry
  const W = 900, H = 340, L = 40, R = 130, T = 10, B = 28;
  const x = (i: number) => L + (snaps.length === 1 ? 0 : (i / (snaps.length - 1)) * (W - L - R));
  const y = (p: number) => T + (1 - p / maxPts) * (H - T - B);
  const pointsAt = (s: Snap, id: string) => (kind === "drivers" ? s.drivers : s.teams).find((r) => r.id === id)?.points ?? 0;

  // teammates
  const mates = Object.values(
    snap.drivers.reduce<Record<string, Row[]>>((acc, r) => { const t = teamOf(season, r.id, snap.round); if (t) (acc[t] ??= []).push(r); return acc; }, {}),
  ).filter((g) => g.length >= 2);

  // h2h
  const dA = a || final.drivers[0]?.id, dB = b || final.drivers[1]?.id;
  const h2h = (() => {
    const s = { aheadA: 0, aheadB: 0, qA: 0, qB: 0 };
    season.races.slice(0, snap.round).forEach((r) => {
      if (!isRaceDone(r)) return;
      const ia = r.results.findIndex((x) => x.driverId === dA), ib = r.results.findIndex((x) => x.driverId === dB);
      if (ia >= 0 && ib >= 0) ia < ib ? s.aheadA++ : s.aheadB++;
      const qa = r.quali.findIndex((x) => x.driverId === dA), qb = r.quali.findIndex((x) => x.driverId === dB);
      if (qa >= 0 && qb >= 0) qa < qb ? s.qA++ : s.qB++;
    });
    return s;
  })();
  const sa = story.after.drivers[dA], sb = story.after.drivers[dB];

  return (
    <div className="space-y-6">
      <PageTitle actions={<div className="flex gap-1">{(["drivers", "teams"] as const).map((k) => <button key={k} className={`btn btn-sm ${kind === k ? "btn-primary" : ""}`} onClick={() => setKind(k)}>{k === "drivers" ? "Drivers" : "Constructors"}</button>)}</div>}>Championship battle</PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat l="Leader after this round" v={nameOf(leader.id)} />
        <Stat l="Gap to P2" v={rows[1] ? `${leader.points - rows[1].points} pts` : "—"} />
        <Stat l="Points still available" v={`${rem}`} />
        <Stat l="Title decided" v={clinch ? `R${clinch.round} · ${clinch.name.replace(" Grand Prix", "")}` : "Still open"} />
      </div>

      <section className="border-y py-4" aria-label="Round highlights">
        <div className="eyebrow mb-3">Round {snap.round} · Momentum</div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><div className="text-xs text-muted-foreground">Biggest points haul</div><div className="font-display text-xl">{story.scorer ? drivers[story.scorer.id]?.name : "—"}</div><div className="num text-gold">+{story.scorer?.gained ?? 0} pts</div></div>
          <div><div className="text-xs text-muted-foreground">Biggest championship climb</div><div className="font-display text-xl">{story.mover ? drivers[story.mover.id]?.name : "—"}</div><div className="num text-points">{story.mover ? `▲ ${story.mover.moved} positions` : "No position gains"}</div></div>
          <div><div className="text-xs text-muted-foreground">Championship lead</div><div className="font-display text-xl">{drivers[story.after.driverStandings[0]?.id]?.name ?? "—"}</div><div className={story.newLeader ? "text-gold text-xs" : "text-muted-foreground text-xs"}>{story.newLeader ? "New leader this round" : "Leader after this round"}</div></div>
        </div>
      </section>

      <section className="panel p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <div className="eyebrow">Points progression</div>
          <select className="field ml-auto" value={top} onChange={(e) => setTop(+e.target.value)}>{[3, 6, 10, 30].map((n) => <option key={n} value={n}>{n === 30 ? "All" : `Top ${n}`}</option>)}</select>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(maxPts * f)} y2={y(maxPts * f)} stroke="currentColor" opacity={0.08} /><text x={L - 6} y={y(maxPts * f) + 4} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.5}>{Math.round(maxPts * f)}</text></g>)}
          {snaps.map((s, i) => <text key={s.raceId} x={x(i)} y={H - 8} textAnchor="middle" fontSize={9} fill="currentColor" opacity={i === idx ? 1 : 0.4} className="cursor-pointer" onClick={() => setAt(i)}>R{s.round}</text>)}
          <line x1={x(idx)} x2={x(idx)} y1={T} y2={H - B} stroke="var(--primary)" opacity={0.5} />
          {chartIds.map((id, n) => {
            const seen = chartIds.slice(0, n).some((o) => colorOf(o, final.round) === colorOf(id, final.round));
            const pts = snaps.map((s, i) => `${x(i)},${y(pointsAt(s, id))}`).join(" ");
            const last = pointsAt(snaps[idx], id);
            return <g key={id}>
              <polyline points={pts} fill="none" stroke={colorOf(id, final.round)} strokeWidth={2} strokeDasharray={seen ? "5 4" : undefined} opacity={0.9} />
              <circle cx={x(idx)} cy={y(last)} r={3.5} fill={colorOf(id, final.round)} />
              <text x={W - R + 6} y={y(pointsAt(final, id)) + 4} fontSize={11} fill="currentColor">{nameOf(id).split(" ").pop()} {pointsAt(final, id)}</text>
            </g>;
          })}
        </svg>
      </section>

      <section className="panel p-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="eyebrow">Season replay</div>
          <Button size="icon" variant="outline" aria-label="Previous round" title="Previous round" onClick={() => { setPlaying(false); setAt(Math.max(0, idx - 1)); }}><SkipBack /></Button>
          <Button size="sm" onClick={() => { if (!playing && idx >= snaps.length - 1) setAt(0); setPlaying(!playing); }}>{playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play"}</Button>
          <Button size="icon" variant="outline" aria-label="Next round" title="Next round" onClick={() => { setPlaying(false); setAt(Math.min(snaps.length - 1, idx + 1)); }}><SkipForward /></Button>
          <input aria-label="Replay round" type="range" min={0} max={snaps.length - 1} value={idx} onChange={(e) => { setPlaying(false); setAt(+e.target.value); }} className="accent-primary min-w-24 flex-1" />
          <span className="font-display text-lg uppercase"><Flag code={snap.country} /> R{snap.round} · {snap.name}</span>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <table className="data-table">
            <thead><tr><th>Pos</th><th></th><th>{kind === "drivers" ? "Driver" : "Team"}</th><th className="r">Pts</th><th className="r">Gap</th><th className="r">+Round</th><th>Title</th></tr></thead>
            <tbody>{rows.slice(0, 20).map((r, i) => {
              const pi = prevRows ? prevRows.findIndex((p) => p.id === r.id) : -1;
              const mv = pi < 0 ? 0 : pi - i;
              const gained = r.points - (prevRows?.find((p) => p.id === r.id)?.points ?? 0);
              return <tr key={r.id} className="fade-in">
                <td className="num">{i + 1}</td>
                <td className="num text-xs">{mv > 0 ? <span className="text-points">▲{mv}</span> : mv < 0 ? <span className="text-primary">▼{-mv}</span> : ""}</td>
                <td><span className="mr-2 inline-block h-3 w-1 align-middle" style={{ background: colorOf(r.id, snap.round) }} />{nameOf(r.id)}</td>
                <td className="r num font-bold">{r.points}</td>
                <td className="r num text-muted-foreground">{i ? `−${leader.points - r.points}` : ""}</td>
                <td className="r num text-muted-foreground">{gained ? `+${gained}` : ""}</td>
                <td className="text-xs">{i === 0 && clinch && snap.round >= clinch.round && kind === "drivers" ? <span className="text-gold">Champion</span> : alive.some((x) => x.id === r.id) ? "In contention" : <span className="text-muted-foreground">Out</span>}</td>
              </tr>;
            })}</tbody>
          </table>
          <div>
            <div className="eyebrow mb-2">Teammate gaps after R{snap.round}</div>
            {mates.map((g) => <div key={g[0].id} className="flex justify-between border-t py-1 text-sm">
              <span><span className="mr-2 inline-block h-3 w-1 align-middle" style={{ background: colorOf(g[0].id, snap.round) }} />{drivers[g[0].id]?.name.split(" ").pop()} vs {drivers[g[1].id]?.name.split(" ").pop()}</span>
              <span className="num">+{g[0].points - g[1].points}</span></div>)}
          </div>
        </div>
      </section>

      <section className="panel p-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="eyebrow">Head to head (up to R{snap.round})</div>
          <select className="field" value={dA} onChange={(e) => setA(e.target.value)}>{final.drivers.map((d) => <option key={d.id} value={d.id}>{drivers[d.id]?.name}</option>)}</select>
          <span className="text-muted-foreground">vs</span>
          <select className="field" value={dB} onChange={(e) => setB(e.target.value)}>{final.drivers.map((d) => <option key={d.id} value={d.id}>{drivers[d.id]?.name}</option>)}</select>
        </div>
        <table className="data-table max-w-xl">
          <tbody>
            {([
              ["Points", pointsAt(snap, dA), pointsAt(snap, dB)],
              ["Championship position", snap.drivers.findIndex((d) => d.id === dA) + 1, snap.drivers.findIndex((d) => d.id === dB) + 1],
              ["Finished ahead", h2h.aheadA, h2h.aheadB],
              ["Out-qualified", h2h.qA, h2h.qB],
              ["Wins", sa?.wins ?? 0, sb?.wins ?? 0],
              ["Podiums", sa?.podiums ?? 0, sb?.podiums ?? 0],
            ] as [string, number, number][]).map(([l, va, vb]) => {
              const lowBetter = l.startsWith("Championship");
              const wa = lowBetter ? va < vb : va > vb, wb = lowBetter ? vb < va : vb > va;
              return <tr key={l}><td className={`r num ${wa ? "font-bold text-gold" : ""}`}>{va}</td><td className="text-center text-xs text-muted-foreground">{l}</td><td className={`num ${wb ? "font-bold text-gold" : ""}`}>{vb}</td></tr>;
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Stat({ l, v }: { l: string; v: string }) {
  return <div className="panel p-3"><div className="eyebrow">{l}</div><div className="font-display text-xl uppercase">{v}</div></div>;
}
