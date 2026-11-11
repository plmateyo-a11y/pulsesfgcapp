import { createFileRoute, Link } from "@tanstack/react-router";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, TeamLink, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, pad2 } from "@/lib/f1/format";
import { raceHighlights } from "@/lib/f1/highlights";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, TrendingUp } from "lucide-react";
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
  const highlights = last ? raceHighlights(last) : undefined;
  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-2">
      {last && highlights && (
        <section className="min-w-0 border-b pb-6 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><div className="eyebrow">Latest race · R{pad2(season.races.indexOf(last) + 1)}</div><h2 className="mt-1 font-display text-2xl font-bold"><Flag code={last.country} /> {last.name}</h2></div>
            <Button asChild variant="outline" size="sm"><Link to="/seasons/$seasonId/races/$raceId" params={{ seasonId, raceId: last.id }}>Full results <ArrowUpRight /></Link></Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {highlights.podium.map((r) => <div key={r.driverId} className="flex min-w-0 items-center gap-4 border-l-2 border-border pl-4"><span className={`font-display text-4xl font-bold ${r.position === 1 ? "text-gold" : r.position === 2 ? "text-silver" : "text-bronze"}`}>{r.position}</span><div className="min-w-0 text-sm [&_a]:whitespace-normal"><DriverLink seasonId={seasonId} driverId={r.driverId} /><div className="eyebrow mt-1">{r.position === 1 ? "Race winner" : "Podium"}</div></div></div>)}
          </div>
          {highlights.mover && <div className="mt-5 flex flex-wrap items-center gap-2 text-sm"><TrendingUp size={16} className="text-points" /><span className="text-muted-foreground">Biggest gain</span><DriverLink seasonId={seasonId} driverId={highlights.mover.driverId} /><span className="num text-points">+{highlights.mover.gained} places</span></div>}
        </section>
      )}
      <section className="min-w-0 overflow-x-auto">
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
      <section className="min-w-0 overflow-x-auto">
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
