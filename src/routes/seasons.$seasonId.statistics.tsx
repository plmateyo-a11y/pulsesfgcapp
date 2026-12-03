import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, PageTitle, TeamLink } from "@/components/f1/bits";
import { downloadFile, fmt1, pct, toCsv } from "@/lib/f1/format";
import { teammateDuels } from "@/lib/f1/teammates";
import { seasonTeamIds, type DriverStat, type TeamStat } from "@/lib/f1/compute";
import { teamAt } from "@/lib/f1/sim";
import type { Season } from "@/lib/f1/types";
import { useState } from "react";

export const Route = createFileRoute("/seasons/$seasonId/statistics")({
  head: () => ({ meta: [{ title: "Statistics — F1 Season Studio" }, { name: "description", content: "Detailed driver, team and season statistics." }, { property: "og:title", content: "Statistics — F1 Season Studio" }, { property: "og:description", content: "Detailed driver, team and season statistics." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Statistics,
});

const DCOLS: [string, (d: DriverStat) => string | number][] = [
  ["Starts", (d) => d.starts], ["Wins", (d) => d.wins], ["Podiums", (d) => d.podiums], ["Poles", (d) => d.poles], ["FL", (d) => d.fl],
  ["Pts", (d) => d.points], ["DNF", (d) => d.dnf], ["DNS", (d) => d.dns], ["DSQ", (d) => d.dsq],
  ["Best", (d) => d.best ?? "—"], ["Worst", (d) => d.worst ?? "—"], ["Avg fin", (d) => fmt1(d.avg)], ["Avg Q", (d) => fmt1(d.avgQuali)], ["Best Q", (d) => d.bestQuali ?? "—"],
  ["Laps", (d) => d.laps], ["Led", (d) => d.lapsLed], ["Pts/race", (d) => (d.starts ? (d.points / d.starts).toFixed(2) : "—")],
  ["Win%", (d) => pct(d.wins, d.starts)], ["Pod%", (d) => pct(d.podiums, d.starts)], ["Pole%", (d) => pct(d.poles, d.starts)], ["DNF%", (d) => pct(d.dnf, d.starts)],
];
const TCOLS: [string, (t: TeamStat) => string | number][] = [
  ["Starts", (t) => t.starts], ["Wins", (t) => t.wins], ["Podiums", (t) => t.podiums], ["Poles", (t) => t.poles], ["FL", (t) => t.fl], ["Pts", (t) => t.points],
  ["DNF", (t) => t.dnf], ["Double pod.", (t) => t.doublePodiums], ["1-2", (t) => t.oneTwos], ["Avg fin", (t) => fmt1(t.avg)], ["Best", (t) => t.best ?? "—"],
];

function Statistics() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  if (!season || !stats) return null;
  const ds = stats.driverStandings;
  const top = (k: keyof DriverStat) => { const s = [...ds].sort((a, b) => (b[k] as number) - (a[k] as number))[0]; return s && (s[k] as number) > 0 ? `${drivers[s.id]?.name} (${s[k]})` : "—"; };
  const margin = ds.length > 1 ? ds[0].points - ds[1].points : null;
  const records = [
    ["Most wins", top("wins")], ["Most poles", top("poles")], ["Most podiums", top("podiums")], ["Most fastest laps", top("fl")],
    ["Most DNFs", top("dnf")], ["Most laps led", top("lapsLed")], ["Most points", top("points")],
    ["Championship margin", margin != null ? `${margin} pts (${drivers[ds[0].id]?.name} over ${drivers[ds[1].id]?.name})` : "—"],
    ["Best constructor", stats.teamStandings[0] ? `${teams[stats.teamStandings[0].id]?.constructor} (${stats.teamStandings[0].points})` : "—"],
    ["Worst constructor", stats.teamStandings.at(-1) ? `${teams[stats.teamStandings.at(-1)!.id]?.constructor} (${stats.teamStandings.at(-1)!.points})` : "—"],
  ];
  const exportCsv = () => {
    const rows = [["Driver", ...DCOLS.map((c) => c[0])], ...ds.map((d) => [drivers[d.id]?.name ?? d.id, ...DCOLS.map((c) => c[1](d))])];
    rows.push([], ["Team", ...TCOLS.map((c) => c[0])], ...stats.teamStandings.map((t) => [teams[t.id]?.constructor ?? t.id, ...TCOLS.map((c) => c[1](t))]));
    downloadFile(`${season.year}-statistics.csv`, toCsv(rows as (string | number)[][]), "text/csv");
  };
  return (
    <div className="space-y-8">
      <PageTitle actions={<button className="btn" onClick={exportCsv}><Download size={14} /> Export CSV</button>}>Statistics</PageTitle>
      <section className="grid gap-px overflow-hidden rounded border bg-border sm:grid-cols-2 lg:grid-cols-5">
        {records.map(([l, v]) => <div key={l} className="bg-panel p-3"><div className="eyebrow">{l}</div><div className="mt-1 text-sm">{v}</div></div>)}
      </section>
      <section>
        <h2 className="eyebrow mb-2">Drivers</h2>
        <div className="panel max-h-[70vh] overflow-auto"><table className="data-table">
          <thead><tr><th>Driver</th>{DCOLS.map((c) => <th key={c[0]} className="r">{c[0]}</th>)}</tr></thead>
          <tbody>{ds.map((d) => <tr key={d.id}><td><DriverLink seasonId={seasonId} driverId={d.id} /></td>{DCOLS.map((c) => <td key={c[0]} className={`r num ${c[0] === "Wins" && d.wins ? "text-gold" : ""}`}>{c[1](d)}</td>)}</tr>)}</tbody>
        </table></div>
      </section>
      <section>
        <h2 className="eyebrow mb-2">Teams</h2>
        <div className="panel overflow-auto"><table className="data-table">
          <thead><tr><th>Team</th>{TCOLS.map((c) => <th key={c[0]} className="r">{c[0]}</th>)}</tr></thead>
          <tbody>{stats.teamStandings.map((t) => <tr key={t.id}><td><TeamLink seasonId={seasonId} teamId={t.id} /></td>{TCOLS.map((c) => <td key={c[0]} className="r num">{c[1](t)}</td>)}</tr>)}</tbody>
        </table></div>
      </section>
      <CarRanking season={season} seasonId={seasonId} />
      <section>
        <h2 className="eyebrow mb-2">Teammate head-to-head</h2>
        <div className="panel overflow-auto"><table className="data-table">
          <thead><tr><th>Team</th><th>Driver</th><th className="r">Race</th><th className="r">Quali</th><th>Driver</th><th className="r">Races</th></tr></thead>
          <tbody>{teammateDuels(season).map((d) => <tr key={d.teamId + d.a + d.b}><td><TeamLink seasonId={seasonId} teamId={d.teamId} /></td><td className={d.race[0] > d.race[1] ? "text-gold" : ""}><DriverLink seasonId={seasonId} driverId={d.a} /></td><td className="r num">{d.race[0]}–{d.race[1]}</td><td className="r num">{d.quali[0]}–{d.quali[1]}</td><td className={d.race[1] > d.race[0] ? "text-gold" : ""}><DriverLink seasonId={seasonId} driverId={d.b} /></td><td className="r num">{d.races}</td></tr>)}</tbody>
        </table></div>
      </section>
    </div>
  );
}

/** Car score for a weekend: race pace weighted most, then quali, corners, straights and tyres. */
function carScore(s: Season, teamId: string, round: number) {
  const r = teamAt(s, teamId, round);
  const quali = r.qualiPace;
  const race = r.racePace * 0.6 + r.cornering * 0.15 + r.straight * 0.15 + r.tires * 0.1;
  return { quali, race, overall: race * 0.65 + quali * 0.35 };
}

function CarRanking({ season, seasonId }: { season: Season; seasonId: string }) {
  const races = season.races.map((r, i) => ({ r, round: i + 1 })).filter((x) => x.r.status !== "cancelled");
  const [sel, setSel] = useState(races[0]?.round ?? 1);
  if (!races.length) return null;
  const ids = seasonTeamIds(season);
  const rankAt = (round: number) =>
    ids.map((id) => ({ id, ...carScore(season, id, round) })).sort((a, b) => b.overall - a.overall);
  const ranks = new Map(races.map((x) => [x.round, rankAt(x.round)]));
  const posOf = (round: number, id: string) => (ranks.get(round)?.findIndex((t) => t.id === id) ?? -1) + 1;
  const cur = ranks.get(sel) ?? [];
  const prevRound = races[races.findIndex((x) => x.round === sel) - 1]?.round;
  const lastRound = races.at(-1)!.round;
  const order = [...ids].sort((a, b) => posOf(lastRound, a) - posOf(lastRound, b));
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="eyebrow">Car performance ranking</h2>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Weekend
          <select className="input" aria-label="Weekend" value={sel} onChange={(e) => setSel(+e.target.value)}>
            {races.map((x) => <option key={x.round} value={x.round}>R{x.round} · {x.r.name}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground">Based on each team's car ratings for that round, including upgrades and in-season development.</p>
      <div className="panel overflow-auto"><table className="data-table">
        <thead><tr><th className="r">#</th><th>Team</th><th className="r">Overall</th><th className="r">Quali pace</th><th className="r">Race pace</th><th className="r">Change</th></tr></thead>
        <tbody>{cur.map((t, i) => {
          const d = prevRound ? posOf(prevRound, t.id) - (i + 1) : 0;
          return <tr key={t.id}><td className={`r num ${i === 0 ? "text-gold" : ""}`}>{i + 1}</td><td><TeamLink seasonId={seasonId} teamId={t.id} /></td>
            <td className="r num">{t.overall.toFixed(1)}</td><td className="r num">{t.quali.toFixed(1)}</td><td className="r num">{t.race.toFixed(1)}</td>
            <td className={`r num ${d > 0 ? "text-emerald-400" : d < 0 ? "text-destructive" : "text-muted-foreground"}`}>{d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : "—"}</td></tr>;
        })}</tbody>
      </table></div>
      <div className="panel overflow-auto"><table className="data-table">
        <thead><tr><th>Team</th>{races.map((x) => <th key={x.round} className="r" title={x.r.name}>R{x.round}</th>)}</tr></thead>
        <tbody>{order.map((id) => <tr key={id}><td><TeamLink seasonId={seasonId} teamId={id} /></td>
          {races.map((x) => { const p = posOf(x.round, id); return <td key={x.round} className={`r num ${p === 1 ? "text-gold" : ""} ${x.round === sel ? "bg-white/5" : ""}`}>{p}</td>; })}</tr>)}</tbody>
      </table></div>
    </section>
  );
}
