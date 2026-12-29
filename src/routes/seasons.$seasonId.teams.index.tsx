import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, DriverLink, Empty, TeamBadge } from "@/components/f1/bits";
import { teamVars } from "@/lib/f1/teamIdentity";
import { Flag } from "@/components/f1/bits";
import { flag, uid } from "@/lib/f1/format";
import { lineup, seasonTeamIds } from "@/lib/f1/compute";

export const Route = createFileRoute("/seasons/$seasonId/teams/")({
  head: () => ({ meta: [{ title: "Teams — F1 Season Studio" }, { name: "description", content: "Season teams and constructor database." }, { property: "og:title", content: "Teams — F1 Season Studio" }, { property: "og:description", content: "Season teams and constructor database." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Teams,
});

const COLORS = ["oklch(0.6 0.23 27)", "oklch(0.82 0.16 95)", "oklch(0.6 0.14 250)", "oklch(0.7 0.15 160)", "oklch(0.75 0.15 60)", "oklch(0.85 0.01 260)"];

function Teams() {
  const { seasonId } = Route.useParams();
  const { season, stats, teams, update } = useSeasonData(seasonId);
  const upsertTeam = useStudio((s) => s.upsertTeam);
  const [f, setF] = useState({ existing: "", constructor: "", name: "", nationality: "", engine: "" });
  if (!season || !stats) return null;
  const tIds = seasonTeamIds(season);
  const avail = Object.values(teams).filter((t) => !tIds.includes(t.id));
  const current = lineup(season, Math.max(season.races.length, 1));

  const add = () => {
    let id = f.existing;
    if (!id) {
      if (!f.constructor.trim()) return alert("Enter a constructor name or pick an existing team.");
      id = uid();
      upsertTeam({ id, constructor: f.constructor.trim(), name: f.name || f.constructor, nationality: f.nationality.toUpperCase(), engine: f.engine, principal: "", color: COLORS[Object.keys(teams).length % COLORS.length] });
    }
    update((s) => { if (!s.teamIds.includes(id)) s.teamIds.push(id); });
    setF({ existing: "", constructor: "", name: "", nationality: "", engine: "" });
  };

  return (
    <div>
      <PageTitle>Teams</PageTitle>
      <QuickTeams seasonId={seasonId} />
      <div className="panel mb-4 flex flex-wrap items-end gap-2 p-3">
        <label className="grid gap-1"><span className="eyebrow">Existing team</span>
          <select className="field" value={f.existing} onChange={(e) => setF({ ...f, existing: e.target.value })}>
            <option value="">— new team —</option>{avail.map((t) => <option key={t.id} value={t.id}>{t.constructor}</option>)}</select></label>
        {!f.existing && <>
          <label className="grid gap-1"><span className="eyebrow">Constructor</span><input className="field w-40" value={f.constructor} onChange={(e) => setF({ ...f, constructor: e.target.value })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Full team name</span><input className="field w-56" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Nat. (ISO)</span><input className="field w-16 uppercase" maxLength={2} value={f.nationality} onChange={(e) => setF({ ...f, nationality: e.target.value })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Engine</span><input className="field w-32" value={f.engine} onChange={(e) => setF({ ...f, engine: e.target.value })} /></label>
        </>}
        <button className="btn btn-primary" onClick={add}><Plus size={14} /> Add to season</button>
      </div>
      {tIds.length === 0 ? <Empty>No teams yet.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tIds.map((id) => {
            const t = teams[id];
            const st = stats.teams[id];
            const pos = stats.teamStandings.findIndex((x) => x.id === id) + 1;
            return (
              <article key={id} className="team-card grid content-start gap-3 p-4" style={teamVars(t)} aria-label={t?.constructor}>
                <div className="flex items-start gap-3">
                  <TeamBadge team={t} />
                  <div className="min-w-0 flex-1">
                    <Link to="/seasons/$seasonId/teams/$teamId" params={{ seasonId, teamId: id }} className="font-display block truncate text-xl uppercase leading-tight">{t?.constructor}</Link>
                    <div className="truncate text-xs text-muted-foreground"><Flag code={t?.nationality ?? ""} /> {t?.engine || "Engine not set"}</div>
                  </div>
                  {pos > 0 && <div className="font-display text-2xl" title="Constructors' position">P{pos}</div>}
                </div>
                <div className="grid gap-0.5 border-t pt-2 text-sm font-semibold">
                  {current.filter((c) => c.teamId === id).map((c) => <DriverLink key={c.driverId} seasonId={seasonId} driverId={c.driverId} />)}
                  {!current.some((c) => c.teamId === id) && <span className="font-normal text-muted-foreground">No drivers signed yet</span>}
                </div>
                <div className="flex items-end gap-5 border-t pt-2">
                  {([["Points", st?.points ?? 0], ["Wins", st?.wins ?? 0], ["Podiums", st?.podiums ?? 0]] as const).map(([l, v]) => <div key={l}><div className="stat-label">{l}</div><div className="num text-xl font-bold">{v}</div></div>)}
                  <button className="btn btn-ghost btn-sm btn-danger ml-auto" aria-label={`Remove ${t?.constructor}`} onClick={() => confirm(`Remove ${t?.constructor} from this season?`) && update((s) => { s.teamIds = s.teamIds.filter((x) => x !== id); s.entries.forEach((e) => { if (e.teamId === id) e.teamId = null; }); })}><Trash2 size={14} /></button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function QuickTeams({ seasonId }: { seasonId: string }) {
  const { season, teams, update } = useSeasonData(seasonId);
  const upsertTeam = useStudio((s) => s.upsertTeam);
  const [text, setText] = useState("");
  if (!season) return null;
  const tIds = seasonTeamIds(season);
  const avail = Object.values(teams).filter((t) => !tIds.includes(t.id));
  const bulk = () => {
    const ids: string[] = [];
    text.split("\n").map((l) => l.split(",").map((x) => x.trim())).filter((p) => p[0]).forEach(([c, engine = "", nat = "", color = ""], i) => {
      let t = Object.values(teams).find((x) => x.constructor.toLowerCase() === c.toLowerCase());
      if (!t) { t = { id: uid(), constructor: c, name: c, nationality: nat.toUpperCase(), engine, principal: "", color: color || COLORS[(Object.keys(teams).length + i) % COLORS.length] }; upsertTeam(t); }
      ids.push(t.id);
    });
    update((s) => ids.forEach((id) => !s.teamIds.includes(id) && s.teamIds.push(id)));
    setText("");
  };
  return (
    <div className="panel mb-4 grid gap-3 p-3 text-sm lg:grid-cols-2">
      <div className="grid gap-2">
        <span className="eyebrow">Quick add — one team per line</span>
        <textarea className="field h-24 font-mono text-xs" placeholder={"Constructor, Engine, Nationality, Colour (optional)\nMcLaren, Mercedes, GB, #ff8000"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-sm btn-primary justify-center" onClick={bulk} disabled={!text.trim()}>Add all</button>
      </div>
      <div className="grid content-start gap-2">
        <span className="eyebrow">Click to add an existing team</span>
        <div className="flex max-h-32 flex-wrap gap-1 overflow-auto">
          {avail.map((t) => <button key={t.id} className="btn btn-sm" onClick={() => update((s) => { s.teamIds.push(t.id); })}><span className="h-3 w-1" style={{ background: t.color }} />{t.constructor}</button>)}
        </div>
      </div>
    </div>
  );
}
