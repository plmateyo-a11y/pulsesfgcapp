import { createFileRoute, Link } from "@tanstack/react-router";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, TeamLink, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, pad2 } from "@/lib/f1/format";
import { isRaceDone } from "@/lib/f1/compute";

export const Route = createFileRoute("/seasons/$seasonId/")({
  head: () => ({ meta: [{ title: "Season overview — F1 Season Studio" }, { name: "description", content: "Season overview with standings and latest results." }, { property: "og:title", content: "Season overview — F1 Season Studio" }, { property: "og:description", content: "Season overview with standings and latest results." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Overview,
});

function Overview() {
  const { seasonId } = Route.useParams();
  const { season, stats } = useSeasonData(seasonId);
  if (!season || !stats) return null;
  const last = [...season.races].reverse().find(isRaceDone);
  const next = season.races.find((r) => !isRaceDone(r) && r.status !== "cancelled");
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section>
        <h2 className="eyebrow mb-2">Drivers' championship — top 10</h2>
        {stats.driverStandings.length ? (
          <table className="data-table panel">
            <thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th className="r">Pts</th><th className="r">Wins</th></tr></thead>
            <tbody>{stats.driverStandings.slice(0, 10).map((d, i) => (
              <tr key={d.id}><td className="num">{i + 1}</td><td><DriverLink seasonId={seasonId} driverId={d.id} /></td>
                <td>{d.teamIds.length ? <TeamLink seasonId={seasonId} teamId={d.teamIds[d.teamIds.length - 1]} /> : "—"}</td>
                <td className="r num font-bold">{d.points}</td><td className="r num">{d.wins}</td></tr>))}</tbody>
          </table>
        ) : <Empty>Add drivers to see standings.</Empty>}
      </section>
      <section>
        <h2 className="eyebrow mb-2">Constructors' championship</h2>
        {stats.teamStandings.length ? (
          <table className="data-table panel">
            <thead><tr><th>Pos</th><th>Team</th><th className="r">Pts</th><th className="r">Wins</th></tr></thead>
            <tbody>{stats.teamStandings.map((t, i) => (
              <tr key={t.id}><td className="num">{i + 1}</td><td><TeamLink seasonId={seasonId} teamId={t.id} /></td>
                <td className="r num font-bold">{t.points}</td><td className="r num">{t.wins}</td></tr>))}</tbody>
          </table>
        ) : <Empty>Add teams to see standings.</Empty>}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[["Last race", last], ["Next race", next]].map(([label, r]) => (
            <div key={label as string} className="panel p-4">
              <div className="eyebrow">{label as string}</div>
              {r && typeof r !== "string" ? (
                <Link to="/seasons/$seasonId/races/$raceId" params={{ seasonId, raceId: r.id }} className="mt-1 block hover:text-primary">
                  <span className="num mr-2 text-muted-foreground">R{pad2(season.races.indexOf(r) + 1)}</span><Flag code={r.country} /> {r.name}
                </Link>
              ) : <div className="mt-1 text-muted-foreground">—</div>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
