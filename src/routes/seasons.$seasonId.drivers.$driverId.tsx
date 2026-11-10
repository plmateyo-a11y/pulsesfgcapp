import { formLabel } from "@/lib/f1/sim";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ChevronLeft, Check } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { ResultCell, TeamTag, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { flag, fmt1, pad2, pct } from "@/lib/f1/format";
import { driverCareer } from "@/lib/f1/career";
import type { Driver } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/drivers/$driverId")({
  head: () => ({ meta: [{ title: "Driver profile — F1 Season Studio" }, { name: "description", content: "Driver profile, career timeline and race history." }, { property: "og:title", content: "Driver profile — F1 Season Studio" }, { property: "og:description", content: "Driver profile, career timeline and race history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DriverProfile,
});

function DriverProfile() {
  const { seasonId, driverId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  const seasons = useStudio((s) => s.seasons);
  const upsert = useStudio((s) => s.upsertDriver);
  const career = useMemo(() => driverCareer(seasons, driverId), [seasons, driverId]);
  const d = drivers[driverId];
  if (!season || !stats || !d) return <Empty>Driver not found.</Empty>;
  const st = stats.drivers[driverId];
  const set = (patch: Partial<Driver>) => upsert({ ...d, ...patch });
  const pos = stats.driverStandings.findIndex((x) => x.id === driverId) + 1;
  const age = d.dob ? Math.floor((Date.now() - new Date(d.dob).getTime()) / 3.15576e10) : null;

  return (
    <div>
      <Link to="/seasons/$seasonId/drivers" params={{ seasonId }} className="mb-2 inline-flex items-center text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Drivers</Link>
      <div className="flex flex-wrap items-end gap-6 border-b pb-5">
        <div className="font-display text-7xl font-black leading-none text-muted-foreground">{d.number}</div>
        <div>
          <div className="text-3xl"><Flag code={d.nationality} /></div>
          <div className="eyebrow mt-1">Form: <span className="text-foreground">{formLabel(season.ratings?.form[driverId])}</span></div>
          <input className="cell-input font-display text-4xl font-bold uppercase" value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="ml-auto grid grid-cols-4 gap-6 text-right">
          {[["Pos", pos ? `P${pos}` : "—"], ["Points", st?.points ?? 0], ["Wins", st?.wins ?? 0], ["Podiums", st?.podiums ?? 0]].map(([l, v]) => (
            <div key={l as string}><div className="eyebrow">{l}</div><div className="num text-2xl font-bold">{v}</div></div>))}
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <div className="panel grid gap-2 p-3 text-sm">
            <div className="eyebrow">Profile</div>
            {([["Code", "code"], ["Nationality (ISO)", "nationality"], ["Number", "number"], ["Date of birth", "dob"]] as const).map(([l, k]) => (
              <label key={k} className="flex items-center justify-between gap-2"><span className="text-muted-foreground">{l}</span>
                <input className="cell-input w-32 text-right num" type={k === "dob" ? "date" : "text"} value={d[k]} onChange={(e) => set({ [k]: k === "number" ? +e.target.value || 0 : k === "dob" ? e.target.value : e.target.value.toUpperCase() } as Partial<Driver>)} /></label>))}
            <div className="flex justify-between"><span className="text-muted-foreground">Age</span><span className="num">{age ?? "—"}</span></div>
            <textarea className="field mt-1 min-h-16" placeholder="Notes" value={d.bio} onChange={(e) => set({ bio: e.target.value })} />
          </div>
          <div className="panel p-3 text-sm">
            <div className="eyebrow mb-2">Career (all seasons in studio)</div>
            {([["Seasons", career.tot.seasons], ["Starts", career.tot.starts], ["Wins", career.tot.wins], ["Podiums", career.tot.podiums], ["Poles", career.tot.poles], ["Fastest laps", career.tot.fl], ["Points", career.tot.points], ["World titles", career.tot.titles]] as const).map(([l, v]) => (
              <div key={l} className="flex justify-between py-0.5"><span className="text-muted-foreground">{l}</span><span className={`num ${l === "World titles" && v ? "text-gold" : ""}`}>{v}</span></div>))}
          </div>
          <div className="panel p-3 text-sm">
            <div className="eyebrow mb-2">Timeline</div>
            {career.timeline.map((t) => (
              <Link key={t.seasonId} to="/seasons/$seasonId/drivers/$driverId" params={{ seasonId: t.seasonId, driverId }} className="flex items-center gap-3 py-1 hover:text-primary">
                <span className="num w-10 font-bold">{t.year}</span><span className="text-muted-foreground">—</span>
                <span className="flex flex-col">{t.teamIds.map((id) => <TeamTag key={id} teamId={id} />)}</span>
                <span className="num ml-auto text-xs text-muted-foreground">P{t.pos}</span>
              </Link>))}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          {st && (
            <div className="panel num grid grid-cols-3 gap-3 p-3 text-center text-sm sm:grid-cols-6">
              {[["Starts", st.starts], ["Poles", st.poles], ["FL", st.fl], ["DNF", st.dnf], ["Avg fin.", fmt1(st.avg)], ["Best", st.best ? `P${st.best}` : "—"], ["Win %", pct(st.wins, st.starts)], ["Podium %", pct(st.podiums, st.starts)], ["Laps", st.laps], ["Laps led", st.lapsLed], ["Pts/race", st.starts ? (st.points / st.starts).toFixed(2) : "—"], ["Avg quali", fmt1(st.avgQuali)]].map(([l, v]) => (
                <div key={l as string}><div className="text-lg">{v}</div><div className="eyebrow">{l}</div></div>))}
            </div>
          )}
          <div>
            <h2 className="eyebrow mb-2">{season.year} race-by-race</h2>
            {!st?.history.length ? <Empty>No races yet.</Empty> : (
              <div className="panel overflow-x-auto">
                <table className="data-table">
                  <thead><tr><th>Rd</th><th>Grand Prix</th><th>Team</th><th>Quali</th><th>Grid</th><th>Finish</th><th className="r">Pts</th><th>Status</th><th className="c">FL</th></tr></thead>
                  <tbody>{st.history.map((h) => (
                    <tr key={h.raceId}>
                      <td className="num text-muted-foreground">{pad2(h.round)}</td>
                      <td><Link to="/seasons/$seasonId/races/$raceId" params={{ seasonId, raceId: h.raceId }} className="hover:text-primary"><Flag code={h.country} /> {h.name.replace(" Grand Prix", "")}</Link></td>
                      <td><TeamTag teamId={h.teamId} /></td>
                      <td className="num">{h.quali ? `P${h.quali}` : "—"}</td>
                      <td className="num">{h.grid ? `P${h.grid}` : "—"}</td>
                      <td><ResultCell pos={h.pos} status={h.status} points={h.points} /></td>
                      <td className="r num">{h.status ? h.points : ""}</td>
                      <td className="eyebrow">{h.status === "FIN" && h.pos === 1 ? <span className="text-gold">Win</span> : h.status === "FIN" ? "Finished" : h.status ?? "—"}</td>
                      <td className="c">{h.fl && <Check size={14} className="inline text-dsq" />}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Teams raced for: {[...new Set(career.timeline.flatMap((t) => t.teamIds))].map((id) => teams[id]?.constructor).join(", ") || "—"}</p>
        </div>
      </div>
    </div>
  );
}
