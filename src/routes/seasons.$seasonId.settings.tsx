import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Download, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle } from "@/components/f1/bits";
import { POINTS_PRESETS } from "@/lib/f1/points";
import { downloadFile, ordinal, toCsv } from "@/lib/f1/format";
import { resultPoints, seasonTeamIds, teamOf } from "@/lib/f1/compute";

export const Route = createFileRoute("/seasons/$seasonId/settings")({
  head: () => ({ meta: [{ title: "Season settings — F1 Season Studio" }, { name: "description", content: "Points system, notes, export and backup." }, { property: "og:title", content: "Season settings — F1 Season Studio" }, { property: "og:description", content: "Points system, notes, export and backup." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});

const parse = (s: string) => s.split(/[\s,-]+/).filter(Boolean).map(Number).filter((n) => !isNaN(n));

function SettingsPage() {
  const { seasonId } = Route.useParams();
  const { season, drivers, teams, update } = useSeasonData(seasonId);
  const { deleteSeason, duplicateSeason } = useStudio();
  const navigate = useNavigate();
  if (!season) return null;
  const p = season.points;

  const exportJson = () => {
    const dIds = new Set([...season.entries.map((e) => e.driverId), ...season.races.flatMap((r) => r.results.map((x) => x.driverId))]);
    downloadFile(`season-${season.year}.json`, JSON.stringify({ version: 1, season, drivers: [...dIds].map((id) => drivers[id]).filter(Boolean), teams: seasonTeamIds(season).map((id) => teams[id]).filter(Boolean) }, null, 2));
  };
  const exportCsv = () => {
    const rows: (string | number)[][] = [["Round", "Grand Prix", "Pos", "Driver", "Team", "Grid", "Laps", "Time", "Points", "Status", "Fastest lap"]];
    season.races.forEach((r, i) => r.results.forEach((x, k) => rows.push([i + 1, r.name, k + 1, drivers[x.driverId]?.name ?? x.driverId, teams[teamOf(season, x.driverId, i + 1) ?? ""]?.constructor ?? "", x.grid ?? "", x.laps ?? "", x.time, resultPoints(p, x, k), x.status, x.fastestLap ? "Y" : ""])));
    downloadFile(`season-${season.year}-results.csv`, toCsv(rows), "text/csv");
  };

  return (
    <div className="max-w-3xl space-y-6">
      <PageTitle>Settings</PageTitle>
      <section className="panel grid gap-3 p-4">
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1"><span className="eyebrow">Year</span><input className="field num w-28" type="number" value={season.year} onChange={(e) => update((s) => (s.year = +e.target.value))} /></label>
          <label className="grid flex-1 gap-1"><span className="eyebrow">Season name</span><input className="field" value={season.name} onChange={(e) => update((s) => (s.name = e.target.value))} /></label>
        </div>
        <label className="grid gap-1"><span className="eyebrow">Notes & events</span><textarea className="field min-h-24" value={season.notes} onChange={(e) => update((s) => (s.notes = e.target.value))} /></label>
      </section>

      <section className="panel grid gap-3 p-4">
        <div className="eyebrow">Points system</div>
        <div className="flex flex-wrap gap-1">{Object.keys(POINTS_PRESETS).map((k) => (
          <button key={k} className={`btn btn-sm ${p.preset === k ? "btn-primary" : ""}`} onClick={() => update((s) => (s.points = structuredClone(POINTS_PRESETS[k])))}>{k}</button>))}</div>
        <label className="grid gap-1"><span className="eyebrow">Race points by position (P1, P2, …)</span>
          <input className="field num" defaultValue={p.race.join(", ")} key={p.preset + "r"} onBlur={(e) => update((s) => { s.points.race = parse(e.target.value); s.points.preset = "Custom"; })} /></label>
        <label className="grid gap-1"><span className="eyebrow">Sprint points</span>
          <input className="field num" defaultValue={p.sprint.join(", ")} key={p.preset + "s"} onBlur={(e) => update((s) => { s.points.sprint = parse(e.target.value); s.points.preset = "Custom"; })} /></label>
        <div className="flex flex-wrap gap-4">
          <label className="grid gap-1"><span className="eyebrow">Fastest lap bonus</span><input className="field num w-24" type="number" value={p.fastestLap} onChange={(e) => update((s) => { s.points.fastestLap = +e.target.value; s.points.preset = "Custom"; })} /></label>
          <label className="grid gap-1"><span className="eyebrow">…only if finishing top</span><input className="field num w-24" type="number" value={p.flTopN} onChange={(e) => update((s) => { s.points.flTopN = +e.target.value; s.points.preset = "Custom"; })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Pole bonus</span><input className="field num w-24" type="number" value={p.pole} onChange={(e) => update((s) => { s.points.pole = +e.target.value; s.points.preset = "Custom"; })} /></label>
        </div>
        <div className="num text-xs text-muted-foreground">{p.race.map((v, i) => `${ordinal(i + 1)} ${v}`).join(" · ")}</div>
      </section>

            <section className="panel flex flex-wrap gap-2 p-4">
        <Link to="/appearance" className="btn">Appearance & themes</Link>
        <button className="btn" onClick={exportJson}><Download size={14} /> Export season (JSON)</button>
        <button className="btn" onClick={exportCsv}><Download size={14} /> Export results (CSV)</button>
        <button className="btn" onClick={() => { const id = duplicateSeason(seasonId); if (id) navigate({ to: "/seasons/$seasonId", params: { seasonId: id } }); }}>Duplicate season</button>
        <button
          className="btn btn-danger"
          onClick={() => {
            if (confirm("Reset all race results? This clears all race and sprint results, resetting every round to scheduled while keeping all drivers, teams, and settings.")) {
              update((s) => {
                s.races.forEach((r) => {
                  r.results = [];
                  r.sprintResults = [];
                  r.status = "scheduled";
                  delete r.summary;
                });
              });
            }
          }}
        >
          Reset all race results
        </button>
        <button className="btn btn-danger ml-auto" onClick={() => { if (confirm("Delete this season permanently?")) { deleteSeason(seasonId); navigate({ to: "/" }); } }}><Trash2 size={14} /> Delete season</button>
      </section>

    </div>
  );
}
