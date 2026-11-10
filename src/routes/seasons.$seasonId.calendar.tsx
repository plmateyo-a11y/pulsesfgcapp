import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { PageTitle, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, pad2, uid } from "@/lib/f1/format";
import type { RaceStatus } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/calendar")({
  head: () => ({ meta: [{ title: "Calendar — F1 Season Studio" }, { name: "description", content: "Edit the race calendar." }, { property: "og:title", content: "Calendar — F1 Season Studio" }, { property: "og:description", content: "Edit the race calendar." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Calendar,
});

function Calendar() {
  const { seasonId } = Route.useParams();
  const { season, update } = useSeasonData(seasonId);
  if (!season) return null;
  const move = (i: number, d: number) => update((s) => {
    const j = i + d;
    if (j < 0 || j >= s.races.length) return;
    [s.races[i], s.races[j]] = [s.races[j], s.races[i]];
  });
  const add = () => update((s) => s.races.push({ id: uid(), name: `Round ${s.races.length + 1} Grand Prix`, circuit: "", country: "", date: "", sprint: false, status: "scheduled", results: [], sprintResults: [], quali: [], notes: "" }));
  return (
    <div>
      <PageTitle actions={<button className="btn btn-primary" onClick={add}><Plus size={14} /> Add race</button>}>Race calendar</PageTitle>
      {season.races.length === 0 ? <Empty>No races yet. Add the first round.</Empty> : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Rd</th><th>Grand Prix</th><th>Circuit</th><th>Country (ISO)</th><th>Date</th><th className="c">Sprint</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {season.races.map((r, i) => {
                const set = (patch: Partial<typeof r>) => update((s) => Object.assign(s.races[i], patch));
                return (
                  <tr key={r.id}>
                    <td className="num text-muted-foreground">{pad2(i + 1)}</td>
                    <td><input className="cell-input min-w-48" value={r.name} onChange={(e) => set({ name: e.target.value })} /></td>
                    <td><input className="cell-input min-w-40" value={r.circuit} onChange={(e) => set({ circuit: e.target.value })} /></td>
                    <td><span className="mr-1"><Flag code={r.country} /></span><input className="cell-input inline w-14 num uppercase" maxLength={2} value={r.country} onChange={(e) => set({ country: e.target.value.toUpperCase() })} /></td>
                    <td><input className="cell-input num" type="date" value={r.date} onChange={(e) => set({ date: e.target.value })} /></td>
                    <td className="c"><input type="checkbox" checked={r.sprint} onChange={(e) => set({ sprint: e.target.checked })} /></td>
                    <td><select className="cell-input" value={r.status} onChange={(e) => set({ status: e.target.value as RaceStatus })}>
                      <option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></td>
                    <td className="r">
                      <Link to="/seasons/$seasonId/races/$raceId" params={{ seasonId, raceId: r.id }} className="btn btn-sm">Open</Link>
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, -1)}><ArrowUp size={12} /></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => move(i, 1)}><ArrowDown size={12} /></button>
                      <button className="btn btn-ghost btn-sm" title="Duplicate" onClick={() => update((s) => s.races.splice(i + 1, 0, { ...structuredClone(s.races[i]), id: uid(), name: s.races[i].name + " (copy)" }))}><Copy size={12} /></button>
                      <button className="btn btn-ghost btn-sm btn-danger" onClick={() => confirm(`Delete ${r.name}?`) && update((s) => s.races.splice(i, 1))}><Trash2 size={12} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
