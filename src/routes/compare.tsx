import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudio } from "@/lib/f1/store";
import { compareSeasons, type ComparisonMetric } from "@/lib/f1/comparison";
import { computeSeason } from "@/lib/f1/compute";

export const Route = createFileRoute("/compare")({
  head: () => ({ meta: [{ title: "Season Comparison — F1 Season Studio" }, { name: "description", content: "Compare drivers and constructors across Formula 1 seasons by points, wins and podiums." }, { property: "og:title", content: "Season Comparison — F1 Season Studio" }, { property: "og:description", content: "Compare season results and per-race performance side by side." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Comparison,
});

function Comparison() {
  const { seasons, drivers, teams } = useStudio();
  const [leftId, setLeft] = useState("");
  const [rightId, setRight] = useState("");
  const [mode, setMode] = useState<"drivers" | "teams">("drivers");
  const [metric, setMetric] = useState<ComparisonMetric>("points");
  const [perRace, setPerRace] = useState(false);
  const [search, setSearch] = useState("");
  const a = seasons.find((s) => s.id === leftId) ?? seasons[0];
  const b = seasons.find((s) => s.id === rightId) ?? seasons[1] ?? seasons[0];
  const rows = useMemo(() => a && b ? compareSeasons(a, b, mode, metric, teams, perRace) : [], [a, b, mode, metric, teams, perRace]);
  const name = (id?: string) => id ? (mode === "drivers" ? drivers[id]?.name : teams[id]?.constructor) ?? id : "—";
  const shown = rows.filter((r) => name(r.leftId ?? r.rightId).toLowerCase().includes(search.toLowerCase()));
  const max = Math.max(1, ...rows.flatMap((r) => [r.left ?? 0, r.right ?? 0]));
  const format = (value: number | null) => value == null ? "—" : perRace ? value.toFixed(2) : String(value);
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
    <Button asChild variant="ghost" size="sm"><Link to="/"><ArrowLeft /> Seasons</Link></Button>
    <h1 className="mt-5 font-display text-4xl font-bold uppercase">Season Comparison</h1>
    {!a || !b ? <div className="mt-8 border-y py-10 text-muted-foreground">No seasons available.</div> : <>
      <div className="mt-6 grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
        {([a, b] as const).map((season, index) => <label key={index} className={`grid min-w-0 gap-2 ${index === 0 ? "text-teal" : "text-gold"}`}><span className="eyebrow">Season {index === 0 ? "A" : "B"}</span><select aria-label={`Season ${index === 0 ? "A" : "B"}`} className="field w-full" value={season.id} onChange={(e) => index === 0 ? setLeft(e.target.value) : setRight(e.target.value)}>{seasons.map((s) => <option key={s.id} value={s.id}>{s.year} · {s.name || "Untitled"}</option>)}</select><span className="num text-xs">{computeSeason(season).completed}/{computeSeason(season).total} races · {season.points.preset}</span></label>)}
        <Button className="sm:col-start-2 sm:row-start-1" variant="outline" size="icon" aria-label="Swap seasons" title="Swap seasons" onClick={() => { setLeft(b.id); setRight(a.id); }}><ArrowLeftRight /></Button>
      </div>
      {a.id === b.id && <div className="mt-4 text-sm text-muted-foreground">Same season selected on both sides.</div>}
      <div className="my-6 flex flex-wrap items-center gap-3 border-y py-4">
        <div className="flex gap-1" role="group" aria-label="Comparison type">{(["drivers", "teams"] as const).map((m) => <Button key={m} size="sm" variant={mode === m ? "secondary" : "ghost"} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === "drivers" ? "Drivers" : "Constructors"}</Button>)}</div>
        <select aria-label="Comparison metric" className="field" value={metric} onChange={(e) => setMetric(e.target.value as ComparisonMetric)}><option value="points">Points</option><option value="wins">Wins</option><option value="podiums">Podiums</option></select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={perRace} onChange={(e) => setPerRace(e.target.checked)} />Per completed race</label>
        <input className="field ml-auto w-full sm:w-52" aria-label="Search competitors" placeholder="Search competitors…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="panel overflow-x-auto"><table className="data-table"><thead><tr><th>{mode === "drivers" ? "Driver" : "Constructor"}</th><th className="r">A</th><th className="r">B</th><th className="r">B − A</th><th>Performance</th></tr></thead><tbody>{shown.map((r) => <tr key={r.key}><td>{name(r.leftId ?? r.rightId)}</td><td className="r num text-teal">{format(r.left)}</td><td className="r num text-gold">{format(r.right)}</td><td className="r num">{r.left == null || r.right == null ? "—" : `${r.right - r.left > 0 ? "+" : ""}${format(r.right - r.left)}`}</td><td><div className="grid w-32 gap-1 sm:w-48"><progress className="comparison-bar comparison-a" max={max} value={r.left ?? 0} aria-label={`${name(r.leftId ?? r.rightId)} season A`} /><progress className="comparison-bar comparison-b" max={max} value={r.right ?? 0} aria-label={`${name(r.leftId ?? r.rightId)} season B`} /></div></td></tr>)}</tbody></table>{!shown.length && <div className="p-6 text-muted-foreground">No matching competitors.</div>}</div>
    </>}
  </main>;
}