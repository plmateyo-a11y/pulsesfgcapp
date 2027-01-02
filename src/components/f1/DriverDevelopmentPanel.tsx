import { ability, careerStage, DEVELOPMENT_ACTIVITIES, DEVELOPMENT_ATTRIBUTES, ensureDevelopment, trainingAvailable, trainActivity } from "@/lib/f1/careerDevelopment";
import { driverR } from "@/lib/f1/sim";
import type { Season } from "@/lib/f1/types";

export function DriverDevelopmentPanel({ season, update }: { season: Season; update: (fn: (s: Season) => void) => void }) {
  // Rendering an old/imported save never mutates it; the first action persists migration.
  const c = season.driverMode!;
  const d = c.development ?? ensureDevelopment(structuredClone(season));
  const r = driverR(season, c.driverId), current = ability(r), available = trainingAvailable(season);
  const baseline = d.history[0];
  const samples = d.history.filter((x) => x.round === 0 || !d.history.some((y) => y.season === x.season && y.round > x.round));
  const min = Math.max(0, Math.floor(Math.min(current, ...samples.map((x) => x.ability)) - 2)), max = Math.min(100, Math.ceil(Math.max(d.potential, current) + 2));
  const x = (i: number) => 45 + i / Math.max(1, samples.length - 1) * 640;
  const y = (n: number) => 140 - (n - min) / Math.max(1, max - min) * 115;
  const formText = d.form > 1 ? "Strong form" : d.form < -1 ? "Finding rhythm" : "Steady form";
  return <>
    <section className="panel grid content-start gap-4 p-4 text-sm lg:col-span-2" aria-label="Driver development overview">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="eyebrow">Driver development</div><h2 className="font-display text-2xl">Age {d.age}{d.ageEstimated ? " (estimated)" : ""} · {careerStage(d.age)}</h2></div><span className={`num ${d.form > 1 ? "text-teal" : d.form < -1 ? "text-destructive" : "text-muted-foreground"}`}>{formText} · {d.form >= 0 ? "+" : ""}{d.form.toFixed(1)}</span></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Current ability", current.toFixed(1)], ["Potential range", `${Math.max(Math.round(current), Math.floor(d.potential - 2))}–${Math.min(100, Math.ceil(d.potential + 1))}`], ["Confidence", `${Math.round(d.confidence)} / 100`], ["Experience", `${Math.round(d.experience)} / 100`]].map(([label, value]) => <div key={label} className="border-l-2 border-primary pl-3"><div className="eyebrow">{label}</div><div className="num text-xl">{value}</div></div>)}
      </div>
      <p className="text-xs text-muted-foreground">Talent sets your headroom; age, experience and focused practice shape gradual growth. Form and confidence change weekend performance, not your permanent ability.</p>
      <div className="grid gap-2">
        {DEVELOPMENT_ATTRIBUTES.map(([k, label]) => {
          const value = k === "feedback" ? d.feedback : r[k], start = baseline?.ratings[k] ?? value, diff = value - start;
          return <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t pt-2 sm:grid-cols-[160px_minmax(0,1fr)_100px]">
            <span>{label}</span><div className="relative hidden h-2 overflow-hidden rounded bg-muted sm:block"><div className="absolute h-full bg-primary/25" style={{ width: `${d.ceilings[k]}%` }} /><div className="absolute h-full bg-primary" style={{ width: `${value}%` }} /></div>
            <span className="num text-right">{value.toFixed(1)} <span className={diff >= 0 ? "text-teal" : "text-destructive"}>{diff >= 0 ? "+" : ""}{diff.toFixed(1)}</span></span>
          </div>;
        })}
      </div>
      <details><summary className="cursor-pointer text-xs text-muted-foreground">Attribute development history</summary><div className="mt-2 overflow-x-auto"><table className="w-full text-xs"><thead><tr><th>Season / round</th>{DEVELOPMENT_ATTRIBUTES.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead><tbody>{d.history.slice().reverse().map((h, i) => <tr key={i}><td className="whitespace-nowrap">{h.year} / R{h.round}</td>{DEVELOPMENT_ATTRIBUTES.map(([k]) => <td className="num" key={k}>{h.ratings[k].toFixed(1)}</td>)}</tr>)}</tbody></table></div></details>
      <div className="eyebrow">Career progression · {d.starts} Grand Prix starts</div>
      <svg viewBox="0 0 720 180" className="w-full" role="img" aria-label="Career ability progression graph">
        {[min, Math.round((min + max) / 2), max].map((n) => <g key={n}><path d={`M45 ${y(n)}H685`} stroke="currentColor" opacity="0.15" /><text x="5" y={y(n) + 4} fill="currentColor" fontSize="11">{n}</text></g>)}
        <path d={`M45 ${y(d.potential)}H685`} stroke="var(--primary)" strokeDasharray="5 5" opacity="0.45" />
        <polyline points={samples.map((h, i) => `${x(i)},${y(h.ability)}`).join(" ")} fill="none" stroke="var(--primary)" strokeWidth="3" />
        {samples.map((h, i) => <g key={i}><circle cx={x(i)} cy={y(h.ability)} r="4" fill="var(--primary)"><title>{h.year} R{h.round}: {h.ability.toFixed(1)}</title></circle>{(i === 0 || i === samples.length - 1) && <text x={x(i)} y="169" textAnchor="middle" fontSize="11" fill="currentColor">{h.year}</text>}</g>)}
      </svg>
      <p className="text-xs text-muted-foreground">Solid line: current ability. Dashed line: estimated potential. Attribute bars show remaining development headroom.</p>
    </section>
    <section className="panel grid content-start gap-3 p-4 text-sm" aria-label="Training and development">
      <div className="eyebrow">Training & development</div>
      <p className="text-xs text-muted-foreground">One activity per race weekend. Practice produces small gains with diminishing returns, never instant +1 upgrades. Unused sessions do not accumulate.</p>
      <p className="num text-xs">{available ? "1 training session available" : season.races.some((r) => r.status === "scheduled") ? "Session used — next opportunity after the race" : "Training closed — season complete"}</p>
      {DEVELOPMENT_ACTIVITIES.map((a) => <button key={a.id} className="btn flex-col items-start whitespace-normal text-left" disabled={!available || (a.fitness < 0 && c.fitness + a.fitness < 30)} onClick={() => update((s) => { trainActivity(s, a.id); })}><span>{a.label}</span><span className="text-xs opacity-70">{a.description}</span></button>)}
    </section>
    <section className="panel grid content-start gap-3 p-4 text-sm" aria-label="Career milestones">
      <div className="eyebrow">Career milestones</div><p className="text-xs text-muted-foreground">Achievements give small, one-time confidence and experience boosts — not spendable skill points.</p>
      {d.milestones.length ? d.milestones.map((m) => <div key={m} className="border-t pt-2 text-gold">✓ {m}</div>) : <p className="text-muted-foreground">Your next achievement starts here.</p>}
    </section>
    <section className="panel grid gap-3 p-4 text-sm lg:col-span-2" aria-label="Season performance history">
      <div className="eyebrow">Season-by-season performance</div>
      {d.seasons.length ? <div className="overflow-x-auto"><table className="w-full"><thead><tr>{["Year", "Starts", "Points", "Wins", "Podiums", "Championship"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{d.seasons.map((h) => <tr key={h.season}>{[h.year, h.starts, h.points, h.wins, h.podiums, h.position ? `P${h.position}` : "—"].map((v, i) => <td key={i} className="num">{v}</td>)}</tr>)}</tbody></table></div> : <p className="text-muted-foreground">Complete a season to add its performance record.</p>}
    </section>
  </>;
}
