import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Trophy, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { DriverLink, PageTitle, TeamLink, ResultCell, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { computeTitleMath } from "@/lib/f1/titleMath";

export const Route = createFileRoute("/seasons/$seasonId/standings")({
  head: () => ({
    meta: [
      { title: "Standings — F1 Season Studio" },
      { name: "description", content: "Drivers' and constructors' championship standings and title math." },
      { property: "og:title", content: "Standings — F1 Season Studio" },
      { property: "og:description", content: "Drivers' and constructors' championship standings and title math." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Standings,
});

function Standings() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  const [showEliminated, setShowEliminated] = useState(false);

  const titleMath = useMemo(() => {
    if (!season || !stats) return null;
    return computeTitleMath(season, stats);
  }, [season, stats]);

  if (!season || !stats) return null;
  const leader = stats.driverStandings[0]?.points ?? 0;

  return (
    <div className="space-y-8">
      <PageTitle>Championship standings</PageTitle>
      <p className="-mt-6 text-xs text-muted-foreground">
        Ties are broken by countback: points, then wins, second places, third places, and so on. Points system: {season.points.preset} ({season.points.race.join("-")}).
      </p>

      {/* Championship Decider Card */}
      {titleMath && (
        <section className="panel p-4 bg-gradient-to-r from-card/80 to-muted/20 border-l-4 border-l-primary space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="text-amber-400" size={18} />
              <span className="font-bold tracking-wider text-xs uppercase">
                {titleMath.driverChampion
                  ? "World Championship Decided"
                  : `${titleMath.remainingRaces} rounds remaining · ${titleMath.maxDriverPtsRemaining} max pts available`}
              </span>
            </div>
            <span className="text-xs px-2 py-0.5 rounded font-mono font-bold bg-primary/10 text-primary">
              {titleMath.driverContenders.length} {titleMath.driverContenders.length === 1 ? "Driver in Contention" : "Drivers in Contention"}
            </span>
          </div>

          {titleMath.driverChampion ? (
            <div className="text-sm font-semibold text-amber-400">
              🏆 {drivers[titleMath.driverChampion]?.name ?? titleMath.driverChampion} has clinched the {season.year} FIA Formula 1 World Drivers' Championship!
            </div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {titleMath.driverClinchNext && (
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <AlertCircle size={14} />
                  <span>Match point: {drivers[stats.driverStandings[0]?.id]?.name} {titleMath.driverClinchNext}</span>
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <span>In contention: {titleMath.driverContenders.map((c) => drivers[c.id]?.name.split(" ").pop()).join(", ")}</span>
                {titleMath.driverEliminated.length > 0 && (
                  <button
                    onClick={() => setShowEliminated(!showEliminated)}
                    className="text-xs hover:underline flex items-center gap-1 text-foreground"
                  >
                    {titleMath.driverEliminated.length} mathematically eliminated {showEliminated ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                )}
              </div>
              {showEliminated && titleMath.driverEliminated.length > 0 && (
                <div className="pt-1 text-[11px] text-muted-foreground/80">
                  Eliminated: {titleMath.driverEliminated.map((e) => drivers[e.id]?.name).join(", ")}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Main Standings Tables */}
      <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
        <section>
          <h2 className="eyebrow mb-2">Drivers</h2>
          {stats.driverStandings.length === 0 ? (
            <Empty>No drivers.</Empty>
          ) : (
            <div className="panel overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Driver</th>
                    <th>Team</th>
                    <th className="r">Pts</th>
                    <th className="r">Gap</th>
                    <th className="r">Wins</th>
                    <th className="r">Podiums</th>
                    <th className="r">Poles</th>
                    <th className="r">FL</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.driverStandings.map((d, i) => (
                    <tr key={d.id}>
                      <td className={`num font-bold ${i === 0 ? "res-win" : ""}`}>{i + 1}</td>
                      <td>
                        <DriverLink seasonId={seasonId} driverId={d.id} />
                      </td>
                      <td>
                        {d.teamIds.map((t) => (
                          <span key={t} className="mr-3">
                            <TeamLink seasonId={seasonId} teamId={t} />
                          </span>
                        ))}
                      </td>
                      <td className="r num font-bold">{d.points}</td>
                      <td className="r num text-muted-foreground">{i ? `-${leader - d.points}` : ""}</td>
                      <td className="r num">{d.wins}</td>
                      <td className="r num">{d.podiums}</td>
                      <td className="r num">{d.poles}</td>
                      <td className="r num">{d.fl}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <h2 className="eyebrow mb-2">Constructors</h2>
          <div className="panel overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Team</th>
                  <th className="r">Pts</th>
                  <th className="r">Wins</th>
                  <th className="r">Podiums</th>
                  <th className="r">Poles</th>
                  <th className="r">FL</th>
                </tr>
              </thead>
              <tbody>
                {stats.teamStandings.map((t, i) => (
                  <tr key={t.id}>
                    <td className={`num font-bold ${i === 0 ? "res-win" : ""}`}>{i + 1}</td>
                    <td>
                      <TeamLink seasonId={seasonId} teamId={t.id} />
                    </td>
                    <td className="r num font-bold">{t.points}</td>
                    <td className="r num">{t.wins}</td>
                    <td className="r num">{t.podiums}</td>
                    <td className="r num">{t.poles}</td>
                    <td className="r num">{t.fl}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {season.races.length > 0 && stats.driverStandings.length > 0 && (
        <section>
          <h2 className="eyebrow mb-2">Race-by-race matrix</h2>
          <div className="panel overflow-x-auto">
            <table className="data-table text-xs">
              <thead>
                <tr>
                  <th>Driver</th>
                  {season.races.map((r) => (
                    <th key={r.id} className="c" title={r.name}>
                      <Flag code={r.country} />
                    </th>
                  ))}
                  <th className="r">Pts</th>
                </tr>
              </thead>
              <tbody>
                {stats.driverStandings.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <DriverLink seasonId={seasonId} driverId={d.id} />
                    </td>
                    {season.races.map((r) => {
                      const h = d.history.find((x) => x.raceId === r.id);
                      return (
                        <td key={r.id} className="c">
                          {h ? <ResultCell pos={h.pos} status={h.status} points={h.points} /> : ""}
                        </td>
                      );
                    })}
                    <td className="r num font-bold">{d.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
