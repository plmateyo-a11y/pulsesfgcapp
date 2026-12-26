import { Link } from "@tanstack/react-router";
import { useStudio } from "@/lib/f1/store";
import { flagUrl, resultClass, resultLabel } from "@/lib/f1/format";
import type { Status, Team } from "@/lib/f1/types";
import { initials, teamVars } from "@/lib/f1/teamIdentity";

export function TeamTag({ teamId }: { teamId: string | null | undefined }) {
  const t = useStudio((s) => (teamId ? s.teams[teamId] : undefined));
  if (!t) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className="team-bar" style={{ background: t.color }} />
      {t.logo && <img src={t.logo} alt="" className="h-4 w-6 object-contain" />}
      {t.constructor}
    </span>
  );
}

/** The team's uploaded logo, or a clearly-marked monogram placeholder until one is added. */
export function TeamBadge({ team, size = 44, className = "" }: { team: Team | undefined; size?: number; className?: string }) {
  if (!team) return null;
  if (team.logo)
    return <span className={`team-logo ${className}`} style={{ width: size * 1.45, height: size }}><img src={team.logo} alt={`${team.constructor} logo`} className="h-full w-full object-contain" /></span>;
  return (
    <span className={`team-badge ${className}`} style={{ ...teamVars(team), width: size, height: size, fontSize: size * 0.34 }} role="img" aria-label={`${team.constructor} (logo placeholder)`} title="Placeholder: upload the team logo on its team page">
      {initials(team.constructor)}
    </span>
  );
}

export function DriverLink({ seasonId, driverId }: { seasonId: string; driverId: string }) {
  const d = useStudio((s) => s.drivers[driverId]);
  return (
    <Link to="/seasons/$seasonId/drivers/$driverId" params={{ seasonId, driverId }} className="hover:text-primary">
      <Flag code={d?.nationality ?? ""} className="mr-1.5" />
      {d?.name ?? driverId}
    </Link>
  );
}

export function TeamLink({ seasonId, teamId }: { seasonId: string; teamId: string }) {
  return (
    <Link to="/seasons/$seasonId/teams/$teamId" params={{ seasonId, teamId }} className="hover:text-primary">
      <TeamTag teamId={teamId} />
    </Link>
  );
}

export function ResultCell({ pos, status, points = 0 }: { pos: number | null; status: Status | null; points?: number }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return <span className={`num ${resultClass(pos, status, points)}`}>{resultLabel(pos, status)}</span>;
}

export function PageTitle({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="page-title mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-bold uppercase">{children}</h1>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="panel p-6 text-sm text-muted-foreground">{children}</div>;
}

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const url = flagUrl(code);
  if (!url) return <span className={`inline-block w-[18px] ${className}`} />;
  return <img src={url} alt={code} className={`inline-block h-3 w-[18px] rounded-[1px] object-cover align-[-1px] ${className}`} loading="lazy" />;
}
