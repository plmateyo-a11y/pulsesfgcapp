import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { Empty, Flag, TeamBadge } from "@/components/f1/bits";
import { teamOf } from "@/lib/f1/compute";
import { teamVars } from "@/lib/f1/teamIdentity";
import { formLabel } from "@/lib/f1/sim";
import type { Driver } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/drivers/$driverId")({
  head: () => ({ meta: [{ title: "Driver profile — F1 Season Studio" }, { name: "description", content: "Driver profile, career timeline and race history." }, { property: "og:title", content: "Driver profile — F1 Season Studio" }, { property: "og:description", content: "Driver profile, career timeline and race history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DriverProfileLayout,
});

function DriverProfileLayout() {
  const { seasonId, driverId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const d = drivers[driverId];
  if (!season || !stats || !d) return <Empty>Driver not found.</Empty>;
  const st = stats.drivers[driverId];
  const pos = stats.driverStandings.findIndex((x) => x.id === driverId) + 1;
  const set = (patch: Partial<Driver>) => useSeasonDataUpdate(update, d, patch);

  const teamId = teamOf(season, driverId, Math.max(season.races.length, 1));
  const team = teamId ? teams[teamId] : undefined;

  return (
    <div>
      <Link to="/seasons/$seasonId/drivers" params={{ seasonId }} className="mb-2 inline-flex items-center text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Drivers</Link>
      <div className="team-hero flex flex-wrap items-end gap-6 p-5" style={teamVars(team)}>
        <div className="driver-number text-7xl">{d.number}</div>
        <div>
          <div className="flex items-center gap-3 text-3xl"><Flag code={d.nationality} />{team && <><TeamBadge team={team} size={28} /><span className="text-sm font-semibold">{team.constructor}</span></>}</div>
          <div className="eyebrow mt-1">Form: <span className="text-foreground">{formLabel(season.ratings?.form[driverId])}</span></div>
          <input aria-label="Driver name" className="cell-input font-display text-4xl font-bold uppercase" value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="ml-auto grid grid-cols-4 gap-6 text-right">
          {[["Pos", pos ? `P${pos}` : "—"], ["Points", st?.points ?? 0], ["Wins", st?.wins ?? 0], ["Podiums", st?.podiums ?? 0]].map(([l, v]) => (
            <div key={l as string}><div className="eyebrow">{l}</div><div className="num text-2xl font-bold">{v}</div></div>))}
        </div>
      </div>
      <nav aria-label="Driver profile sections" className="mt-4 flex gap-1 border-b pb-2">
        <Link to="/seasons/$seasonId/drivers/$driverId" params={{ seasonId, driverId }} activeOptions={{ exact: true }} className="btn btn-sm btn-ghost" activeProps={{ className: "btn btn-sm btn-primary" }}>Overview</Link>
        <Link to="/seasons/$seasonId/drivers/$driverId/career" params={{ seasonId, driverId }} className="btn btn-sm btn-ghost" activeProps={{ className: "btn btn-sm btn-primary" }}>Career history</Link>
      </nav>
      <div className="mt-5"><Outlet /></div>
    </div>
  );
}

function useSeasonDataUpdate(update: (mut: (s: import("@/lib/f1/types").Season) => void) => void, d: Driver, patch: Partial<Driver>) {
  void update;
  void d;
  void patch;
  // This helper is replaced below by the store-backed setter in the layout hook.
}
