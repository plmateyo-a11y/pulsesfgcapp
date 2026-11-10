import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { DriverLink, PageTitle, TeamTag, Empty } from "@/components/f1/bits";
import { seasonTeamIds, teamOf } from "@/lib/f1/compute";
import { uid } from "@/lib/f1/format";

export const Route = createFileRoute("/seasons/$seasonId/transfers")({
  head: () => ({ meta: [{ title: "Transfers — F1 Season Studio" }, { name: "description", content: "Move drivers between teams from any round." }, { property: "og:title", content: "Transfers — F1 Season Studio" }, { property: "og:description", content: "Move drivers between teams from any round." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Transfers,
});

function Transfers() {
  const { seasonId } = Route.useParams();
  const { season, drivers, teams, update } = useSeasonData(seasonId);
  const seasons = useStudio((s) => s.seasons);
  const [f, setF] = useState({ driverId: "", toTeamId: "", round: 1, fee: "", note: "" });
  if (!season) return null;
  const tIds = seasonTeamIds(season);
  const from = f.driverId ? teamOf(season, f.driverId, f.round) : null;

  const submit = () => {
    if (!f.driverId) return alert("Choose a driver.");
    const toTeamId = f.toTeamId || null;
    if (toTeamId === from) return alert("Driver is already in that team at this round.");
    update((s) => s.transfers.push({ id: uid(), driverId: f.driverId, fromTeamId: from, toTeamId, effectiveRound: f.round, fee: f.fee, note: f.note }));
    setF({ ...f, fee: "", note: "" });
  };

  const log = seasons.flatMap((s) => s.transfers.map((t) => ({ s, t }))).sort((a, b) => b.s.year - a.s.year || b.t.effectiveRound - a.t.effectiveRound);

  return (
    <div>
      <PageTitle>Transfers</PageTitle>
      <div className="panel mb-6 flex flex-wrap items-end gap-2 p-3">
        <label className="grid gap-1"><span className="eyebrow">Driver</span>
          <select className="field" value={f.driverId} onChange={(e) => setF({ ...f, driverId: e.target.value })}>
            <option value="">—</option>{season.entries.map((e) => <option key={e.driverId} value={e.driverId}>{drivers[e.driverId]?.name}</option>)}</select></label>
        <div className="grid gap-1"><span className="eyebrow">From</span><div className="field min-w-32"><TeamTag teamId={from} /></div></div>
        <ArrowRight size={16} className="mb-2 text-muted-foreground" />
        <label className="grid gap-1"><span className="eyebrow">To</span>
          <select className="field" value={f.toTeamId} onChange={(e) => setF({ ...f, toTeamId: e.target.value })}>
            <option value="">— leaves / reserve —</option>{tIds.map((t) => <option key={t} value={t}>{teams[t]?.constructor}</option>)}</select></label>
        <label className="grid gap-1"><span className="eyebrow">Effective round</span>
          <select className="field" value={f.round} onChange={(e) => setF({ ...f, round: +e.target.value })}>
            {(season.races.length ? season.races : [{ id: "x", name: "Round 1" }]).map((r, i) => <option key={r.id} value={i + 1}>R{i + 1} · {r.name}</option>)}</select></label>
        <label className="grid gap-1"><span className="eyebrow">Fee (optional)</span><input className="field w-28" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
        <label className="grid gap-1"><span className="eyebrow">Note</span><input className="field w-56" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <button className="btn btn-primary" onClick={submit}>Confirm transfer</button>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">Results from the effective round onwards count for the new team; earlier results stay with the old team.</p>
      <h2 className="eyebrow mb-2">Transfer log — all seasons</h2>
      {log.length === 0 ? <Empty>No transfers yet.</Empty> : (
        <div className="panel overflow-x-auto"><table className="data-table">
          <thead><tr><th>Season</th><th>Round</th><th>Driver</th><th>From</th><th></th><th>To</th><th>Fee</th><th>Note</th><th></th></tr></thead>
          <tbody>{log.map(({ s, t }) => (
            <tr key={t.id}>
              <td className="num font-bold">{s.year}</td><td className="num">R{t.effectiveRound}</td>
              <td><DriverLink seasonId={s.id} driverId={t.driverId} /></td>
              <td><TeamTag teamId={t.fromTeamId} /></td><td><ArrowRight size={12} className="text-muted-foreground" /></td><td><TeamTag teamId={t.toTeamId} /></td>
              <td className="num">{t.fee}</td><td className="text-muted-foreground">{t.note}</td>
              <td className="r">{s.id === seasonId && <button className="btn btn-ghost btn-sm btn-danger" onClick={() => update((x) => { x.transfers = x.transfers.filter((y) => y.id !== t.id); })}><Trash2 size={12} /></button>}</td>
            </tr>))}</tbody>
        </table></div>
      )}
    </div>
  );
}
