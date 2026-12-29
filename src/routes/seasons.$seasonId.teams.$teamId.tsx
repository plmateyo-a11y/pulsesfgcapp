import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { ChevronLeft } from "lucide-react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { DriverLink, ResultCell, Empty } from "@/components/f1/bits";
import { Flag, TeamBadge } from "@/components/f1/bits";
import { teamVars } from "@/lib/f1/teamIdentity";
import { flag, fmt1, pad2 } from "@/lib/f1/format";
import { teamCareer } from "@/lib/f1/career";
import type { Team } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/teams/$teamId")({
  head: () => ({ meta: [{ title: "Team profile — F1 Season Studio" }, { name: "description", content: "Team profile, statistics and history across seasons." }, { property: "og:title", content: "Team profile — F1 Season Studio" }, { property: "og:description", content: "Team profile, statistics and history across seasons." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: TeamProfile,
});

function TeamProfile() {
  const { seasonId, teamId } = Route.useParams();
  const { season, stats, teams } = useSeasonData(seasonId);
  const seasons = useStudio((s) => s.seasons);
  const upsert = useStudio((s) => s.upsertTeam);
  const career = useMemo(() => teamCareer(seasons, teamId), [seasons, teamId]);
  const t = teams[teamId];
  if (!season || !stats || !t) return <Empty>Team not found.</Empty>;
  const st = stats.teams[teamId];
  const set = (p: Record<string, string>) => upsert({ ...t, ...p } as Team);
  const pos = stats.teamStandings.findIndex((x) => x.id === teamId) + 1;

  return (
    <div>
      <Link to="/seasons/$seasonId/teams" params={{ seasonId }} className="mb-2 inline-flex items-center text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Teams</Link>
      <div className="team-hero flex flex-wrap items-center gap-6 p-5" style={teamVars(t)}>
        <TeamBadge team={t} size={64} />
        <div>
          <div className="text-sm text-muted-foreground"><Flag code={t.nationality} /> {t.name}</div>
          <input className="cell-input font-display text-4xl font-bold uppercase" value={t.constructor} onChange={(e) => set({ constructor: e.target.value })} />
        </div>
        <div className="ml-auto grid grid-cols-4 gap-6 text-right">
          {[["Pos", pos ? `P${pos}` : "—"], ["Points", st?.points ?? 0], ["Wins", st?.wins ?? 0], ["1-2s", st?.oneTwos ?? 0]].map(([l, v]) => (
            <div key={l as string}><div className="eyebrow">{l}</div><div className="num text-2xl font-bold">{v}</div></div>))}
        </div>
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <div className="panel grid gap-2 p-3 text-sm">
            <div className="eyebrow">Profile</div>
            {([["Team name", "name"], ["Nationality", "nationality"], ["Engine", "engine"], ["Team principal", "principal"]] as const).map(([l, k]) => (
              <label key={k} className="flex items-center justify-between gap-2"><span className="text-muted-foreground">{l}</span>
                <input className="cell-input w-40 text-right" value={t[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>))}
            <label className="flex items-center justify-between"><span className="text-muted-foreground">Logo</span>
              <input type="file" accept="image/*" className="w-40 text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 300_000) return alert("Choose a logo smaller than 300 KB."); const r = new FileReader(); r.onload = () => set({ logo: r.result as string }); r.readAsDataURL(f); }} /></label>
            {t.logo && <><img src={t.logo} alt="" className="h-12 object-contain" /><button className="btn btn-ghost btn-sm justify-self-start" onClick={() => set({ logo: "" })}>Remove logo</button></>}
          </div>
          <div className="panel p-3 text-sm">
            <div className="eyebrow mb-2">All-time (studio)</div>
            {Object.entries({ Seasons: career.tot.seasons, Championships: career.tot.titles, Starts: career.tot.starts, Wins: career.tot.wins, Podiums: career.tot.podiums, Poles: career.tot.poles, "Fastest laps": career.tot.fl, Points: career.tot.points, DNFs: career.tot.dnf }).map(([l, v]) => (
              <div key={l} className="flex justify-between py-0.5"><span className="text-muted-foreground">{l}</span><span className="num">{v}</span></div>))}
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          {st && <div className="panel num grid grid-cols-3 gap-3 p-3 text-center text-sm sm:grid-cols-6">
            {[["Starts", st.starts], ["Podiums", st.podiums], ["Double pod.", st.doublePodiums], ["Poles", st.poles], ["FL", st.fl], ["DNF", st.dnf], ["Avg fin.", fmt1(st.avg)], ["Best", st.best ? `P${st.best}` : "—"]].map(([l, v]) => (
              <div key={l as string}><div className="text-lg">{v}</div><div className="eyebrow">{l}</div></div>))}
          </div>}
          <div>
            <h2 className="eyebrow mb-2">History across seasons</h2>
            <div className="panel overflow-x-auto"><table className="data-table">
              <thead><tr><th>Year</th><th>Pos</th><th className="r">Pts</th><th className="r">Wins</th><th>Drivers</th></tr></thead>
              <tbody>{career.timeline.map((c) => (
                <tr key={c.seasonId}><td className="num font-bold">{c.year}</td><td className={`num ${c.pos === 1 ? "res-win" : ""}`}>P{c.pos}</td><td className="r num">{c.points}</td><td className="r num">{c.wins}</td>
                  <td className="space-x-3">{c.driverIds.map((d) => <DriverLink key={d} seasonId={c.seasonId} driverId={d} />)}</td></tr>))}</tbody>
            </table></div>
          </div>
          <div>
            <h2 className="eyebrow mb-2">{season.year} best finish per race</h2>
            {!st?.perRace.length ? <Empty>No results yet.</Empty> : <div className="panel overflow-x-auto"><table className="data-table">
              <thead><tr><th>Rd</th><th>Grand Prix</th><th>Best</th><th className="r">Pts</th></tr></thead>
              <tbody>{st.perRace.map((p) => { const i = season.races.findIndex((r) => r.id === p.raceId); const r = season.races[i]; return (
                <tr key={p.raceId}><td className="num text-muted-foreground">{pad2(i + 1)}</td><td><Flag code={r.country} /> {r.name}</td><td><ResultCell pos={p.best} status={p.status} points={p.points} /></td><td className="r num">{p.points}</td></tr>); })}</tbody>
            </table></div>}
          </div>
        </div>
      </div>
    </div>
  );
}
