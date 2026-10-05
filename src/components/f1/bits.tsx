import { Link } from "@tanstack/react-router";
import { useStudio } from "@/lib/f1/store";
import { flag, resultClass, resultLabel } from "@/lib/f1/format";
import type { Status } from "@/lib/f1/types";

export function TeamTag({ teamId }: { teamId: string | null | undefined }) {
  const t = useStudio((s) => (teamId ? s.teams[teamId] : undefined));
  if (!t) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="team-bar" style={{ background: t.color }} />
      {t.constructor}
    </span>
  );
}

export function DriverLink({ seasonId, driverId }: { seasonId: string; driverId: string }) {
  const d = useStudio((s) => s.drivers[driverId]);
  return (
    <Link to="/seasons/$seasonId/drivers/$driverId" params={{ seasonId, driverId }} className="hover:text-primary">
      <span className="mr-1">{flag(d?.nationality ?? "")}</span>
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
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-display text-2xl font-bold uppercase tracking-wide">{children}</h1>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="panel p-6 text-sm text-muted-foreground">{children}</div>;
}
