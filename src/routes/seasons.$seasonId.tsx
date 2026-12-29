import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Activity, Briefcase, GitBranch, Dices, BarChart3, CalendarDays, Flag, Image, LayoutGrid, Repeat, Settings, Shield, Trophy, Users, ChevronLeft, UserRound } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { teamVars } from "@/lib/f1/teamIdentity";

export const Route = createFileRoute("/seasons/$seasonId")({
  head: () => ({
    meta: [
      { title: "Season — F1 Season Studio" },
      { name: "description", content: "Edit races, results, drivers and teams for this Formula 1 season." },
      { property: "og:title", content: "Season — F1 Season Studio" },
      { property: "og:description", content: "Edit races, results, drivers and teams for this Formula 1 season." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }],
  }),
  component: SeasonLayout,
});

const TABS = [
  { to: "/seasons/$seasonId", label: "Overview", icon: LayoutGrid, exact: true },
  { to: "/seasons/$seasonId/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/seasons/$seasonId/results", label: "Race Results", icon: Flag },
  { to: "/seasons/$seasonId/drivers", label: "Drivers", icon: Users },
  { to: "/seasons/$seasonId/teams", label: "Teams", icon: Shield },
  { to: "/seasons/$seasonId/standings", label: "Standings", icon: Trophy },
  { to: "/seasons/$seasonId/battle", label: "Title Battle", icon: Activity },
  { to: "/seasons/$seasonId/statistics", label: "Statistics", icon: BarChart3 },
  { to: "/seasons/$seasonId/simulation", label: "Simulation", icon: Dices },
  { to: "/seasons/$seasonId/career", label: "Manager career", icon: Briefcase },
  { to: "/seasons/$seasonId/driver-career", label: "Driver career", icon: UserRound },
  { to: "/seasons/$seasonId/whatif", label: "What if", icon: GitBranch },
  { to: "/seasons/$seasonId/transfers", label: "Transfers", icon: Repeat },
  { to: "/seasons/$seasonId/graphics", label: "Graphics", icon: Image },
  { to: "/seasons/$seasonId/settings", label: "Settings", icon: Settings },
] as const;

const GROUPS = [
  { label: "Race weekend", tabs: TABS.slice(0, 3) },
  { label: "Championship", tabs: [TABS[5], TABS[6], TABS[7]] },
  { label: "Paddock", tabs: [TABS[3], TABS[4], TABS[12]] },
  { label: "Studio", tabs: [TABS[8], TABS[9], TABS[10], TABS[11], TABS[13], TABS[14]] },
];

function SeasonLayout() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  if (!season || !stats)
    return (
      <div className="p-10">
        <p className="text-muted-foreground">Season not found.</p>
        <Link to="/" className="btn mt-4">Back to dashboard</Link>
      </div>
    );
  const dl = stats.completed ? stats.driverStandings[0] : undefined;
  const cl = stats.completed ? stats.teamStandings[0] : undefined;
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="glass-bar z-10 border-b md:sticky md:top-0 md:h-screen md:w-52 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <Link to="/" className="flex items-center gap-1 px-4 py-4 text-xs text-muted-foreground hover:text-foreground">
          <ChevronLeft size={14} /> <span className="font-display text-sm font-bold uppercase tracking-widest">F1 Season Studio</span>
        </Link>
        <nav className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-col">
          {GROUPS.map((group) => (
            <div key={group.label} className="flex shrink-0 gap-0.5 md:mt-3 md:flex-col">
              <div className="eyebrow hidden px-3 pb-1 md:block">{group.label}</div>
              {group.tabs.map((t) => (
                <Link key={t.to} to={t.to} params={{ seasonId }} activeOptions={{ exact: "exact" in t }} className="tab-link">
                  <t.icon size={14} /> {t.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="glass-bar season-header top-0 z-10 sm:sticky flex flex-wrap items-end gap-x-10 gap-y-3 border-b px-4 py-4 sm:px-6" style={teamVars(cl ? teams[cl.id] : undefined)} data-leader={cl ? "true" : undefined}>
          <div>
            <div className="font-display text-5xl font-black leading-none">{season.year}</div>
            {season.name && <div className="mt-1 text-sm text-muted-foreground">{season.name}</div>}
          </div>
          <Stat label="Drivers' leader" value={dl ? drivers[dl.id]?.name : "—"} sub={dl ? `${dl.points} pts` : ""} team={dl ? teams[dl.teamIds.at(-1) ?? ""] : undefined} />
          <Stat label="Constructors' leader" value={cl ? teams[cl.id]?.constructor : "—"} sub={cl ? `${cl.points} pts` : ""} team={cl ? teams[cl.id] : undefined} />
          <div className="min-w-40">
            <div className="eyebrow">Season progress</div>
            <div className="num text-lg">{stats.completed} / {stats.total} races</div>
            <div className="mt-1 h-1 w-40 bg-muted"><div className="h-1 bg-primary transition-all" style={{ width: `${stats.total ? (stats.completed / stats.total) * 100 : 0}%` }} /></div>
          </div>
        </header>
        <main className="fade-in p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, team }: { label: string; value?: string; sub?: string; team?: { color: string } }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="flex items-center gap-2 text-lg font-semibold">{team && <span className="team-bar" style={{ background: team.color, height: "1.2rem" }} />}{value ?? "—"} <span className="num text-sm text-gold">{sub}</span></div>
    </div>
  );
}
