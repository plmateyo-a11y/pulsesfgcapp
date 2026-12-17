import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { TYRE_COLOR } from "@/lib/f1/broadcast";
import { buildCommentary, stintsUpTo, towerAt, type CommentaryKind } from "@/lib/f1/replay";
import type { Compound, RaceEvent, RaceReplay } from "@/lib/f1/sim";

const SPEEDS = [1, 5, 10] as const;
/** Real time per lap at 1x. */
const LAP_MS = 1500;

export const COMPOUND_COLOR: Record<Compound, string> = TYRE_COLOR;
const COMPOUND_LETTER: Record<Compound, string> = { soft: "S", medium: "M", hard: "H" };
const KIND_STYLE: Record<CommentaryKind, string> = {
  start: "text-foreground", pass: "text-foreground", undercut: "text-teal", pit: "text-muted-foreground", retire: "text-destructive",
  sc: "text-yellow-400", vsc: "text-yellow-400", fastest: "text-purple-400", battle: "text-muted-foreground", lead: "text-gold", finish: "text-gold",
};

function Tyre({ compound, age }: { compound: Compound; age: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={`${compound} · ${age} laps old`}>
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border-2 text-[9px] font-black leading-none" style={{ borderColor: COMPOUND_COLOR[compound], color: COMPOUND_COLOR[compound] }}>{COMPOUND_LETTER[compound]}</span>
      <span className="num text-[10px] text-muted-foreground">{age}</span>
    </span>
  );
}

type PitEvent = Extract<RaceEvent, { type: "pit" }>;

/** Stationary time of a pit stop: green when quick, amber when ordinary, red when the crew lost time. */
function PitBadge({ stationary }: { stationary: number }) {
  const quick = stationary < 2.6, slow = stationary > 4.0;
  const tone = quick ? "bg-emerald-500/20 text-emerald-400" : slow ? "bg-rose-500/20 text-rose-400" : "bg-amber-500/20 text-amber-400";
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${tone}`} title="Stationary time in the pit box">{stationary.toFixed(1)}s{slow ? " SLOW" : ""}</span>;
}

function Change({ n }: { n: number }) {
  if (!n) return <span className="text-muted-foreground">–</span>;
  return <span className={n > 0 ? "text-emerald-400" : "text-destructive"}>{n > 0 ? "↑" : "↓"}{Math.abs(n)}</span>;
}

/** Live lap-by-lap race viewer: timing tower, radio log and pit strategy graph with speed controls. */
export function RaceViewer({ replay, teamOf, onFinish }: { replay: RaceReplay; teamOf: (driverId: string) => string | undefined; onFinish?: () => void }) {
  const drivers = useStudio((s) => s.drivers);
  const teams = useStudio((s) => s.teams);
  const [lap, setLap] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [mode, setMode] = useState<"interval" | "gap">("interval");
  const finished = useRef(false);
  const label = (id: string) => (drivers[id]?.name ?? id).split(" ").slice(-1)[0];
  const code = (id: string) => drivers[id]?.code ?? id.slice(0, 3).toUpperCase();

  const commentary = useMemo(() => buildCommentary(replay, label), [replay, drivers]); // eslint-disable-line react-hooks/exhaustive-deps
  const tower = useMemo(() => towerAt(replay, lap), [replay, lap]);
  const stints = useMemo(() => stintsUpTo(replay, lap), [replay, lap]);
  const frame = replay.frames[Math.min(lap, replay.laps)];
  // The driver who holds the fastest lap of the race so far.
  const fastestEvent = replay.events.filter((e): e is Extract<RaceEvent, { type: "fastest" }> => e.type === "fastest" && e.lap <= lap).slice(-1)[0];
  const done = lap >= replay.laps;

  useEffect(() => { setLap(0); setPlaying(true); finished.current = false; }, [replay]);
  useEffect(() => {
    if (!playing || done) return;
    const t = setTimeout(() => setLap((l) => Math.min(replay.laps, l + 1)), LAP_MS / speed);
    return () => clearTimeout(t);
  }, [playing, done, lap, speed, replay.laps]);
  useEffect(() => {
    if (done && !finished.current) { finished.current = true; setPlaying(false); onFinish?.(); }
  }, [done, onFinish]);

  const feed = commentary.filter((l) => l.lap <= lap).reverse();
  const skip = () => { setLap(replay.laps); setPlaying(false); };
  const restart = () => { finished.current = false; setLap(0); setPlaying(true); };

  return (
    <section className="panel fade-in grid gap-4 p-4" aria-label="Live race viewer">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="eyebrow mr-2">{replay.sprint ? "Sprint" : "Race"} · live</h2>
        <div className="num text-lg font-bold">LAP {Math.max(1, lap)}<span className="text-muted-foreground">/{replay.laps}</span></div>
        {frame.neutral && <span className="rounded bg-yellow-400 px-2 py-0.5 text-xs font-black uppercase text-black">{frame.neutral === "sc" ? "Safety Car" : "Virtual Safety Car"}</span>}
        {done && <span className="rounded bg-foreground px-2 py-0.5 text-xs font-black uppercase text-background">Chequered flag</span>}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button className="btn btn-sm" onClick={() => (done ? restart() : setPlaying((p) => !p))} aria-label={done ? "Replay" : playing ? "Pause" : "Play"}>
            {done ? <RotateCcw size={14} /> : playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          {SPEEDS.map((s) => <button key={s} className={`btn btn-sm ${speed === s ? "" : "btn-ghost"}`} onClick={() => setSpeed(s)} aria-pressed={speed === s}>{s}x</button>)}
          <button className="btn btn-sm btn-ghost" onClick={skip} disabled={done}><SkipForward size={14} /> Skip to end</button>
        </div>
      </header>
      <input type="range" min={0} max={replay.laps} value={lap} onChange={(e) => { setLap(+e.target.value); setPlaying(false); }} aria-label="Race lap" className="w-full" />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="overflow-x-auto">
          <table className="data-table w-full text-sm">
            <thead>
              <tr>
                <th>Pos</th><th>Driver</th><th className="r">+/− grid</th>
                <th className="r"><button className="underline decoration-dotted" onClick={() => setMode(mode === "interval" ? "gap" : "interval")} title="Switch between interval and gap to leader">{mode === "interval" ? "Interval" : "Gap"}</button></th>
                <th>Tyre</th><th className="r">Stops</th>
              </tr>
            </thead>
            <tbody>
              {tower.map((r) => {
                const tid = teamOf(r.id);
                const t = tid ? teams[tid] : undefined;
                const val = mode === "interval" ? r.interval : r.gap;
                const pit = r.inPit ? replay.events.find((e): e is PitEvent => e.type === "pit" && e.lap === lap && e.id === r.id) : undefined;
                return (
                  <tr key={r.id} className={r.out ? "opacity-50" : ""}>
                    <td className={`num ${r.pos === 1 ? "res-win" : ""}`}>{r.out ? "OUT" : r.pos}</td>
                    <td><span className="inline-flex items-center gap-2"><span className="team-bar" style={{ background: t?.color ?? "#888" }} /><span className="font-semibold">{code(r.id)}</span><span className="hidden text-xs text-muted-foreground sm:inline">{label(r.id)}</span>{fastestEvent?.id === r.id && <span className="rounded bg-purple-500/25 px-1 py-0.5 text-[10px] font-black text-purple-400" title={`Fastest lap so far (lap ${fastestEvent.lap})`}>FL</span>}{r.lastLap !== 0 && <span className="text-xs"><Change n={r.lastLap} /></span>}</span></td>
                    <td className="r num text-xs"><Change n={r.sinceGrid} /></td>
                    <td className="r num">{r.out ? "—" : r.pos === 1 ? (lap === 0 ? "" : "Leader") : lap === 0 ? "" : r.lapsDown && mode === "gap" ? `+${r.lapsDown} LAP` : val == null ? "—" : `+${val.toFixed(1)}s`}</td>
                    <td>{r.inPit ? (pit ? <PitBadge stationary={pit.stationary} /> : <span className="text-xs font-bold text-yellow-400">PIT</span>) : <Tyre compound={r.compound} age={r.age} />}</td>
                    <td className="r num">{r.stops}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid content-start gap-2">
          <h3 className="eyebrow">Radio &amp; commentary</h3>
          <ol className="max-h-[26rem] space-y-1 overflow-y-auto pr-1 text-sm" aria-live="polite">
            {feed.length === 0 && <li className="text-muted-foreground">Cars are on the grid…</li>}
            {feed.map((l, i) => (
              <li key={`${l.lap}-${i}`} className={`border-l-2 pl-2 ${KIND_STYLE[l.kind]}`} style={{ borderColor: "currentColor" }}>
                <span className="num mr-1 text-xs text-muted-foreground">Lap {l.lap}</span>{l.text}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <StrategyGraph replay={replay} stints={stints} lap={lap} code={code} teamColor={(id) => teams[teamOf(id) ?? ""]?.color ?? "#888"} order={tower.filter((r) => !r.out).map((r) => r.id)} />
    </section>
  );
}

function StrategyGraph({ replay, stints, lap, code, teamColor, order }: { replay: RaceReplay; stints: ReturnType<typeof stintsUpTo>; lap: number; code: (id: string) => string; teamColor: (id: string) => string; order: string[] }) {
  const laneH = 15, left = 40, right = 34, top = 18, W = 720;
  const H = top + stints.length * laneH + 6;
  const x = (l: number) => left + (l / replay.laps) * (W - left - right);
  const pos = new Map(order.map((id, i) => [id, i + 1]));
  const ticks = Array.from({ length: Math.floor(replay.laps / 10) + 1 }, (_, i) => i * 10);
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="eyebrow">Pit strategy</h3>
        {(Object.keys(COMPOUND_COLOR) as Compound[]).map((c) => <span key={c} className="inline-flex items-center gap-1 text-xs text-muted-foreground"><span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: COMPOUND_COLOR[c] }} />{c}</span>)}
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[560px] w-full" role="img" aria-label="Tyre stints and pit stops for every driver">
          {ticks.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={top - 4} y2={H - 4} stroke="currentColor" opacity={0.12} /><text x={x(t)} y={10} textAnchor="middle" fontSize={8} fill="currentColor" opacity={0.6}>{t}</text></g>)}
          {stints.map((d, i) => {
            const y = top + i * laneH;
            return (
              <g key={d.id}>
                <rect x={0} y={y + 2} width={3} height={laneH - 5} fill={teamColor(d.id)} />
                <text x={7} y={y + laneH - 4} fontSize={9} fontWeight={700} fill="currentColor">{code(d.id)}</text>
                {d.stints.map((s, k) => <rect key={k} x={x(s.from)} y={y + 2} width={Math.max(1, x(s.to) - x(s.from))} height={laneH - 5} fill={COMPOUND_COLOR[s.compound]} opacity={0.92} rx={1.5} />)}
                {d.pitLaps.map((p) => <circle key={p} cx={x(p - 1)} cy={y + laneH / 2} r={2.6} fill="#111" stroke="#fff" strokeWidth={1} />)}
                {d.outLap && <text x={x(d.outLap - 1) + 3} y={y + laneH - 4} fontSize={9} fontWeight={800} fill="#e8002d">✕</text>}
                <text x={W - right + 6} y={y + laneH - 4} fontSize={9} className="num" fill="currentColor" opacity={0.85}>{d.outLap ? "OUT" : lap === 0 ? d.grid : `P${pos.get(d.id) ?? ""}`}</text>
              </g>
            );
          })}
          <line x1={x(lap)} x2={x(lap)} y1={top - 4} y2={H - 4} stroke="#e8002d" strokeWidth={1.5} />
        </svg>
      </div>
    </div>
  );
}
