import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Award, Flag, Trophy } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { driverCareerDetails } from "@/lib/f1/career";
import { Empty, ResultCell, TeamLink } from "@/components/f1/bits";
import { fmt1, pct } from "@/lib/f1/format";

export const Route = createFileRoute("/seasons/$seasonId/drivers/$driverId/career")({
  head: () => ({ meta: [{ title: "Driver career history — F1 Season Studio" }, { name: "description", content: "Detailed cross-season driver statistics, team stints, milestones and championship history." }, { property: "og:title", content: "Driver career history — F1 Season Studio" }, { property: "og:description", content: "Detailed cross-season driver statistics, team stints, milestones and championship history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CareerHistory,
});

function CareerHistory() {
  const { seasonId, driverId } = Route.useParams();
  const seasons = useStudio((s) => s.seasons);
  const drivers = useStudio((s) => s.drivers);
  const career = useMemo(() => driverCareerDetails(seasons, driverId), [seasons, driverId]);
  const d = drivers[driverId];
  if (!d) return <Empty>Driver not found.</Empty>;
  if (!career.timeline.length) return <Empty>No career results are stored for {d.name} yet.</Empty>;
  const t = career.tot;
  const best = career.records.bestPoints;
  const wins = career.records.bestWins;

  return (
    <div className="space-y-6">
      <section className="panel num grid grid-cols-3 gap-4 p-4 text-center sm:grid-cols-6">
        {[["Seasons", t.seasons], ["Starts", t.starts], ["Wins", t.wins], ["Podiums", t.podiums], ["Poles", t.poles], ["Titles", t.titles], ["Points", t.points], ["Fastest laps", t.fl], ["DNFs", t.dnf], ["Laps led", t.lapsLed], ["Points finishes", t.pointsFinishes], ["Win rate", pct(t.wins, t.starts)]].map(([label, value]) => (
          <div key={label as string}><div className={`text-2xl font-bold ${label === "Titles" && t.titles ? "text-gold" : ""}`}>{value}</div><div className="eyebrow">{label}</div></div>))}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel p-4 text-sm">
          <div className="eyebrow mb-3">Career records</div>
          <div className="space-y-3">
            <div><div className="text-muted-foreground">Best points season</div><div className="num text-xl">{best ? `${best.points} pts` : "—"}</div>{best && <Link className="text-xs text-primary" to="/seasons/$seasonId/drivers/$driverId/career" params={{ seasonId: best.seasonId, driverId }}>{best.year} · {best.name}</Link>}</div>
            <div><div className="text-muted-foreground">Most wins in a season</div><div className="num text-xl">{wins?.wins ?? 0}</div>{wins && <div className="text-xs text-muted-foreground">{wins.year} · {wins.name}</div>}</div>
            <div className="grid grid-cols-2 gap-2 border-t pt-3"><div><div className="text-muted-foreground">Average finish</div><div className="num text-xl">{fmt1(career.averageFinish)}</div></div><div><div className="text-muted-foreground">Average qualifying</div><div className="num text-xl">{fmt1(career.averageQuali)}</div></div></div>
          </div>
        </section>
        <section className="panel p-4 text-sm lg:col-span-2">
          <div className="eyebrow mb-3">Milestones</div>
          {!career.milestones.length ? <p className="text-muted-foreground">Milestones appear when results are recorded.</p> : <div className="grid gap-2 sm:grid-cols-2">{career.milestones.map((m) => (
            <Link key={m.label} to="/seasons/$seasonId/races/$raceId" params={{ seasonId: m.seasonId, raceId: m.raceId }} className="flex items-center gap-3 border-t pt-2 hover:text-primary">
              {m.label === "First victory" ? <Trophy size={18} className="text-gold" /> : m.label === "Debut" ? <Flag size={18} className="text-primary" /> : <Award size={18} className="text-muted-foreground" />}
              <span><span className="block font-semibold">{m.label}</span><span className="text-xs text-muted-foreground">{m.year} {m.race} · {m.detail}</span></span>
            </Link>))}</div>}
        </section>
      </div>

      <section>
        <h2 className="eyebrow mb-2">Season by season</h2>
        <div className="panel overflow-x-auto"><table className="data-table">
          <thead><tr><th>Year</th><th>Team</th><th>Championship</th><th className="r">Starts</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Poles</th><th className="r">FL</th><th className="r">DNF</th><th className="r">Avg finish</th><th className="r">Best</th><th className="r">Points</th></tr></thead>
          <tbody>{career.timeline.map((s) => <tr key={s.seasonId}>
            <td><Link to="/seasons/$seasonId/drivers/$driverId/career" params={{ seasonId: s.seasonId, driverId }} className="num font-bold hover:text-primary">{s.year}</Link>{s.champion && <span className="ml-2 text-gold" title="World champion">★</span>}<div className="max-w-40 truncate text-xs font-normal text-muted-foreground">{s.name}</div></td>
            <td><div className="flex flex-col gap-1">{s.teamIds.length ? s.teamIds.map((id) => <TeamLink key={id} seasonId={s.seasonId} teamId={id} />) : "—"}</div></td>
            <td><ResultCell pos={s.pos || null} status={s.pos ? "FIN" : null} points={s.points} /><div className="text-xs text-muted-foreground">{s.completed}/{s.total} races</div></td>
            <td className="r num">{s.starts}</td><td className="r num">{s.wins || ""}</td><td className="r num">{s.podiums || ""}</td><td className="r num">{s.poles || ""}</td><td className="r num">{s.fl || ""}</td><td className={`r num ${s.dnf ? "res-dnf" : ""}`}>{s.dnf || ""}</td><td className="r num">{fmt1(s.avg)}</td><td className="r num">{s.best ? `P${s.best}` : "—"}</td><td className="r num font-bold">{s.points}</td>
          </tr>)}</tbody>
        </table></div>
      </section>

      <section>
        <h2 className="eyebrow mb-2">Team stints</h2>
        {!career.stints.length ? <Empty>No classified team entries yet.</Empty> : <div className="panel overflow-x-auto"><table className="data-table">
          <thead><tr><th>Team</th><th>Years</th><th className="r">Seasons</th><th className="r">Starts</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Points</th><th className="r">Points / start</th></tr></thead>
          <tbody>{career.stints.map((s) => <tr key={s.teamId}><td><TeamLink seasonId={career.timeline.find((y) => y.teamIds.includes(s.teamId))?.seasonId ?? seasonId} teamId={s.teamId} /></td><td className="num">{s.firstYear}{s.lastYear !== s.firstYear ? `–${s.lastYear}` : ""}</td><td className="r num">{s.seasons}</td><td className="r num">{s.starts}</td><td className="r num">{s.wins}</td><td className="r num">{s.podiums}</td><td className="r num">{s.points}</td><td className="r num">{s.starts ? (s.points / s.starts).toFixed(2) : "—"}</td></tr>)}</tbody>
        </table></div>}
      </section>
    </div>
  );
}
