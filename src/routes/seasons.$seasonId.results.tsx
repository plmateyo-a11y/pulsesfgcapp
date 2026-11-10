import { createFileRoute, Link } from "@tanstack/react-router";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, PageTitle, Empty, TeamTag } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, pad2 } from "@/lib/f1/format";
import { isRaceDone, teamOf } from "@/lib/f1/compute";

export const Route = createFileRoute("/seasons/$seasonId/results")({
  head: () => ({ meta: [{ title: "Race results — F1 Season Studio" }, { name: "description", content: "Winners, poles and fastest laps for every race." }, { property: "og:title", content: "Race results — F1 Season Studio" }, { property: "og:description", content: "Winners, poles and fastest laps for every race." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Results,
});

function Results() {
  const { seasonId } = Route.useParams();
  const { season } = useSeasonData(seasonId);
  if (!season) return null;
  return (
    <div>
      <PageTitle>Race results</PageTitle>
      {season.races.length === 0 ? <Empty>Add races in the Calendar first.</Empty> : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Rd</th><th>Grand Prix</th><th>Winner</th><th>Team</th><th>Pole</th><th>Fastest lap</th><th>Status</th><th></th></tr></thead>
            <tbody>{season.races.map((r, i) => {
              const w = r.results[0];
              const pole = r.results.find((x) => x.grid === 1);
              const fl = r.results.find((x) => x.fastestLap);
              return (
                <tr key={r.id}>
                  <td className="num text-muted-foreground">{pad2(i + 1)}</td>
                  <td><Flag code={r.country} /> {r.name}</td>
                  <td className="text-gold">{isRaceDone(r) && w ? <DriverLink seasonId={seasonId} driverId={w.driverId} /> : "—"}</td>
                  <td>{isRaceDone(r) && w ? <TeamTag teamId={teamOf(season, w.driverId, i + 1)} /> : ""}</td>
                  <td>{pole ? <DriverLink seasonId={seasonId} driverId={pole.driverId} /> : "—"}</td>
                  <td>{fl ? <DriverLink seasonId={seasonId} driverId={fl.driverId} /> : "—"}</td>
                  <td className="eyebrow">{r.status === "cancelled" ? "Cancelled" : isRaceDone(r) ? "Results in" : "Pending"}</td>
                  <td className="r"><Link to="/seasons/$seasonId/races/$raceId" params={{ seasonId, raceId: r.id }} className="btn btn-sm">Edit results</Link></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
