import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, TeamTag, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, uid } from "@/lib/f1/format";
import { seasonTeamIds, teamOf } from "@/lib/f1/compute";

export const Route = createFileRoute("/seasons/$seasonId/drivers/")({
  head: () => ({ meta: [{ title: "Drivers — F1 Season Studio" }, { name: "description", content: "Season driver lineup and driver database." }, { property: "og:title", content: "Drivers — F1 Season Studio" }, { property: "og:description", content: "Season driver lineup and driver database." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Drivers,
});

function Drivers() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const upsertDriver = useStudio((s) => s.upsertDriver);
  const [f, setF] = useState({ name: "", code: "", nationality: "", number: "", teamId: "", existing: "" });
  if (!season || !stats) return null;
  const tIds = seasonTeamIds(season);
  const last = Math.max(season.races.length, 1);
  const notInSeason = Object.values(drivers).filter((d) => !season.entries.some((e) => e.driverId === d.id));

  const add = () => {
    let id = f.existing;
    if (!id) {
      if (!f.name.trim()) return alert("Enter a driver name or pick an existing driver.");
      id = uid();
      upsertDriver({ id, name: f.name.trim(), code: (f.code || f.name.split(" ").pop()!.slice(0, 3)).toUpperCase(), nationality: f.nationality.toUpperCase(), number: +f.number || 0, dob: "", bio: "" });
    }
    update((s) => s.entries.push({ driverId: id, teamId: f.teamId || null, number: +f.number || undefined }));
    setF({ name: "", code: "", nationality: "", number: "", teamId: f.teamId, existing: "" });
  };

  return (
    <div>
      <PageTitle>Drivers</PageTitle>
      <div className="panel mb-4 flex flex-wrap items-end gap-2 p-3">
        <label className="grid gap-1"><span className="eyebrow">Existing driver</span>
          <select className="field" value={f.existing} onChange={(e) => setF({ ...f, existing: e.target.value })}>
            <option value="">— new driver —</option>{notInSeason.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        {!f.existing && <>
          <label className="grid gap-1"><span className="eyebrow">Name</span><input className="field w-48" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Code</span><input className="field w-16 uppercase" maxLength={3} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></label>
          <label className="grid gap-1"><span className="eyebrow">Nat. (ISO)</span><input className="field w-16 uppercase" maxLength={2} value={f.nationality} onChange={(e) => setF({ ...f, nationality: e.target.value })} /></label>
        </>}
        <label className="grid gap-1"><span className="eyebrow">No.</span><input className="field w-16 num" value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></label>
        <label className="grid gap-1"><span className="eyebrow">Team (round 1)</span>
          <select className="field" value={f.teamId} onChange={(e) => setF({ ...f, teamId: e.target.value })}>
            <option value="">— none / joins later —</option>{tIds.map((t) => <option key={t} value={t}>{teams[t]?.constructor}</option>)}</select></label>
        <button className="btn btn-primary" onClick={add}><Plus size={14} /> Add to season</button>
        {tIds.length === 0 && <span className="text-xs text-muted-foreground">Tip: add teams first on the Teams page.</span>}
      </div>
      <QuickAdd seasonId={seasonId} />

      {season.entries.length === 0 ? <Empty>No drivers in this season yet.</Empty> : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>No.</th><th>Driver</th><th>Code</th><th>Starting team</th><th>Current team</th><th className="r">Starts</th><th className="r">Wins</th><th className="r">Pts</th><th></th></tr></thead>
            <tbody>{season.entries.map((e, i) => {
              const d = drivers[e.driverId];
              const st = stats.drivers[e.driverId];
              return (
                <tr key={e.driverId}>
                  <td className="num">{e.number ?? d?.number}</td>
                  <td><Link to="/seasons/$seasonId/drivers/$driverId" params={{ seasonId, driverId: e.driverId }} className="hover:text-primary"><Flag code={d?.nationality ?? ""} /> {d?.name}</Link></td>
                  <td className="num text-muted-foreground">{d?.code}</td>
                  <td><select className="cell-input" value={e.teamId ?? ""} onChange={(ev) => update((s) => (s.entries[i].teamId = ev.target.value || null))}>
                    <option value="">—</option>{tIds.map((t) => <option key={t} value={t}>{teams[t]?.constructor}</option>)}</select></td>
                  <td><TeamTag teamId={teamOf(season, e.driverId, last)} /></td>
                  <td className="r num">{st?.starts ?? 0}</td><td className="r num">{st?.wins ?? 0}</td><td className="r num font-bold">{st?.points ?? 0}</td>
                  <td className="r"><button className="btn btn-ghost btn-sm btn-danger" onClick={() => confirm(`Remove ${d?.name} from this season? Their results stay in races.`) && update((s) => s.entries.splice(i, 1))}><Trash2 size={12} /></button></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function QuickAdd({ seasonId }: { seasonId: string }) {
  const { season, drivers, teams, update } = useSeasonData(seasonId);
  const upsertDriver = useStudio((s) => s.upsertDriver);
  const [text, setText] = useState("");
  if (!season) return null;
  const tIds = seasonTeamIds(season);
  const avail = Object.values(drivers).filter((d) => !season.entries.some((e) => e.driverId === d.id));
  const bulk = () => {
    const rows: { id: string; teamId: string | null; number?: number }[] = [];
    text.split("\n").map((l) => l.split(",").map((x) => x.trim())).filter((p) => p[0]).forEach(([name, nat = "", num = "", team = ""]) => {
      let d = Object.values(drivers).find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!d) { d = { id: uid(), name, code: name.split(" ").pop()!.slice(0, 3).toUpperCase(), nationality: nat.toUpperCase(), number: +num || 0, dob: "", bio: "" }; upsertDriver(d); }
      const t = tIds.find((id) => teams[id]?.constructor.toLowerCase() === team.toLowerCase()) ?? null;
      rows.push({ id: d.id, teamId: t, number: +num || undefined });
    });
    update((s) => rows.forEach((r) => !s.entries.some((e) => e.driverId === r.id) && s.entries.push({ driverId: r.id, teamId: r.teamId, number: r.number })));
    setText("");
  };
  return (
    <div className="panel mb-4 grid gap-3 p-3 text-sm lg:grid-cols-2">
      <div className="grid gap-2">
        <span className="eyebrow">Quick add — one driver per line</span>
        <textarea className="field h-24 font-mono text-xs" placeholder={"Name, Nationality, Number, Team (optional)\nLando Norris, GB, 4, McLaren"} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-sm btn-primary justify-center" onClick={bulk} disabled={!text.trim()}>Add all</button>
      </div>
      <div className="grid content-start gap-2">
        <span className="eyebrow">Click to add an existing driver</span>
        <div className="flex max-h-32 flex-wrap gap-1 overflow-auto">
          {avail.map((d) => <button key={d.id} className="btn btn-sm" onClick={() => update((s) => { s.entries.push({ driverId: d.id, teamId: null }); })}>{d.name}</button>)}
        </div>
      </div>
    </div>
  );
}
