import { createFileRoute } from "@tanstack/react-router";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, PageTitle, TeamLink, ResultCell, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag } from "@/lib/f1/format";

import { teamVars } from "@/lib/f1/teamIdentity";

export const Route = createFileRoute("/seasons/$seasonId/standings")({
  head: () => ({ meta: [{ title: "Standings — F1 Season Studio" }, { name: "description", content: "Drivers' and constructors' championship standings." }, { property: "og:title", content: "Standings — F1 Season Studio" }, { property: "og:description", content: "Drivers' and constructors' championship standings." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Standings,
});

function Standings() {
  const { seasonId } = Route.useParams();
  const { season, stats, teams } = useSeasonData(seasonId);
  if (!season || !stats) return null;
  const leader = stats.driverStandings[0]?.points ?? 0;
  return (
    <div className="space-y-8">
      <PageTitle>Championship standings</PageTitle>
      <p className="-mt-5 text-xs text-muted-foreground">Ties are broken by countback: points, then wins, second places, third places, and so on. Points system: {season.points.preset} ({season.points.race.join("-")}).</p>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] [&>*]:min-w-0">
        <section>
          <h2 className="section-title">Drivers</h2>
          {stats.driverStandings.length === 0 ? <Empty>No drivers.</Empty> : <div className="panel overflow-x-auto"><table className="data-table">
            <thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th className="r">Pts</th><th className="r">Gap</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Poles</th><th className="r">FL</th></tr></thead>
            <tbody>{stats.driverStandings.map((d, i) => (
              <tr key={d.id} className={`row-team ${i === 0 && d.points > 0 ? "row-leader" : ""}`} style={teamVars(teams[d.teamIds.at(-1) ?? ""])}><td className={`pos ${i === 0 ? "res-win" : ""}`}>{i + 1}</td><td><DriverLink seasonId={seasonId} driverId={d.id} /></td>
                <td>{d.teamIds.map((t) => <span key={t} className="mr-3"><TeamLink seasonId={seasonId} teamId={t} /></span>)}</td>
                <td className="r num font-bold">{d.points}</td><td className="r num text-muted-foreground">{i ? `-${leader - d.points}` : ""}</td>
                <td className="r num">{d.wins}</td><td className="r num">{d.podiums}</td><td className="r num">{d.poles}</td><td className="r num">{d.fl}</td></tr>))}</tbody>
          </table></div>}
        </section>
        <section>
          <h2 className="section-title">Constructors</h2>
          <div className="panel overflow-x-auto"><table className="data-table">
            <thead><tr><th>Pos</th><th>Team</th><th className="r">Pts</th><th className="r">Wins</th><th className="r">Podiums</th><th className="r">Poles</th><th className="r">FL</th></tr></thead>
            <tbody>{stats.teamStandings.map((t, i) => (
              <tr key={t.id} className={`row-team ${i === 0 && t.points > 0 ? "row-leader" : ""}`} style={teamVars(teams[t.id])}><td className={`pos ${i === 0 ? "res-win" : ""}`}>{i + 1}</td><td><TeamLink seasonId={seasonId} teamId={t.id} /></td>
                <td className="r num font-bold">{t.points}</td><td className="r num">{t.wins}</td><td className="r num">{t.podiums}</td><td className="r num">{t.poles}</td><td className="r num">{t.fl}</td></tr>))}</tbody>
          </table></div>
        </section>
      </div>
      {season.races.length > 0 && stats.driverStandings.length > 0 && (
        <section>
          <h2 className="section-title">Race-by-race matrix</h2>
          <div className="panel overflow-x-auto"><table className="data-table text-xs">
            <thead><tr><th>Driver</th>{season.races.map((r) => <th key={r.id} className="c" title={r.name}><Flag code={r.country} /></th>)}<th className="r">Pts</th></tr></thead>
            <tbody>{stats.driverStandings.map((d) => (
              <tr key={d.id}><td><DriverLink seasonId={seasonId} driverId={d.id} /></td>
                {season.races.map((r) => { const h = d.history.find((x) => x.raceId === r.id); return <td key={r.id} className="c">{h ? <ResultCell pos={h.pos} status={h.status} points={h.points} /> : ""}</td>; })}
                <td className="r num font-bold">{d.points}</td></tr>))}</tbody>
          </table></div>
        </section>
      )}
    </div>
  );
}
