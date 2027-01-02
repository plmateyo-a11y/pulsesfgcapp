import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle } from "@/components/f1/bits";
import { lineup } from "@/lib/f1/compute";
import { applyContract } from "@/lib/f1/careerMarket";
import { ContractPanel, OfferTerms, PaddockNews } from "@/components/f1/CareerMarketPanels";
import { RaceViewer } from "@/components/f1/RaceViewer";
import type { RaceReplay } from "@/lib/f1/sim";
import { uid } from "@/lib/f1/format";
import { driverR } from "@/lib/f1/sim";
import { TRAIN_COST, careerSeasonCopy, nextRace, pendingRaces, playWeekend, seasonEndOffers, simulateAhead, startCareer, syncCareer, train } from "@/lib/f1/driverMode";
import { advanceSeason, hasHistoricalNext } from "@/lib/f1/progression";
import { PressPanel, RdPanel, StatusPanel } from "@/components/f1/CareerDepthPanels";
import type { CareerWeekendDecision, ContractOffer, TrainingAttribute } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/driver-career")({
  head: () => ({
    meta: [
      { title: "Driver career — F1 Season Studio" },
      { name: "description", content: "Play a multi-season driver career with weekend decisions, training and contracts." },
      { property: "og:title", content: "Driver career — F1 Season Studio" },
      { property: "og:description", content: "Play a multi-season driver career with weekend decisions, training and contracts." },
    ],
  }),
  component: DriverCareerPage,
});

const ATTRS: [TrainingAttribute, string][] = [["qualiPace", "Qualifying"], ["racePace", "Race pace"], ["consistency", "Consistency"], ["overtaking", "Overtaking"], ["tires", "Tyres"], ["wet", "Wet"], ["starts", "Starts"]];

function Choice<T extends string>({ label, value, set, opts }: { label: string; value: T; set: (v: T) => void; opts: [T, string, string][] }) {
  return (
    <div className="grid gap-1">
      <div className="eyebrow">{label}</div>
      <div className="grid gap-1 sm:grid-cols-2">
        {opts.map(([v, l, d]) => (
          <button key={v} aria-pressed={value === v} className={`btn btn-sm flex-col items-start text-left ${value === v ? "btn-primary" : ""}`} onClick={() => set(v)}>
            <span>{l}</span><span className="text-[11px] opacity-70">{d}</span>
          </button>))}
      </div>
    </div>
  );
}

function DriverCareerPage() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams, update } = useSeasonData(seasonId);
  const addSeason = useStudio((s) => s.addSeason);
  const upsertDriver = useStudio((s) => s.upsertDriver);
  const navigate = useNavigate();
  const [mode, setMode] = useState<"existing" | "custom">("existing");
  const [driverId, setDriverId] = useState("");
  const [name, setName] = useState("");
  const [nat, setNat] = useState("GB");
  const [teamId, setTeamId] = useState("");
  const [length, setLength] = useState(5);
  const [dec, setDec] = useState<CareerWeekendDecision>({ prep: "train", qualifying: "balanced", race: "balanced" });
  const [last, setLast] = useState<string>("");
  const [live, setLive] = useState<{ replay: RaceReplay; round: number } | null>(null);
  // Catch the career up with races simulated on other screens, and give older careers a contract.
  const mode2 = season?.driverMode;
  const needsSync = !!mode2 && (!mode2.processed || !mode2.contract || pendingRaces(season!).length > 0);
  useEffect(() => { if (needsSync) update((s) => { syncCareer(s); }); }, [needsSync]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!season || !stats) return null;
  const c = season.driverMode;
  const teamIds = stats.teamStandings.map((t) => t.id).length ? stats.teamStandings.map((t) => t.id) : season.teamIds;

  if (!c) {
    const inSeason = [...new Set(season.entries.map((e) => e.driverId))];
    const ok = teamId && (mode === "existing" ? driverId : name.trim());
    const start = () => {
      let id = driverId;
      if (mode === "custom") {
        id = uid();
        upsertDriver({ id, name: name.trim(), code: name.trim().slice(-3).toUpperCase(), nationality: nat.toUpperCase().slice(0, 2), number: 50, dob: "", bio: "Career mode rookie" });
      }
      const s = careerSeasonCopy(season, `Career: ${mode === "custom" ? name.trim() : drivers[id]?.name} · S1`);
      startCareer(s, id, teamId, length, mode === "custom" ? 76 : undefined);
      addSeason(s);
      navigate({ to: "/seasons/$seasonId/driver-career", params: { seasonId: s.id } });
    };
    return (
      <div>
        <PageTitle>Driver career</PageTitle>
        <div className="panel grid max-w-lg gap-3 p-4 text-sm">
          <p className="text-muted-foreground">Start a career in a separate copy of this season — your original results stay untouched. Make weekend decisions, train, and pick contracts between seasons.</p>
          <div className="flex gap-2">
            <button className={`btn btn-sm ${mode === "existing" ? "btn-primary" : ""}`} onClick={() => setMode("existing")}>Existing driver</button>
            <button className={`btn btn-sm ${mode === "custom" ? "btn-primary" : ""}`} onClick={() => setMode("custom")}>Create rookie</button>
          </div>
          {mode === "existing" ? (
            <select className="field" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
              <option value="">Choose driver…</option>
              {inSeason.map((id) => <option key={id} value={id}>{drivers[id]?.name ?? id}</option>)}
            </select>
          ) : (
            <div className="grid grid-cols-[1fr_80px] gap-2">
              <input className="field" placeholder="Driver name" value={name} onChange={(e) => setName(e.target.value)} />
              <input className="field" placeholder="Nat." value={nat} maxLength={2} onChange={(e) => setNat(e.target.value)} />
            </div>
          )}
          <select className="field" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            <option value="">Choose team…</option>
            {teamIds.map((id) => <option key={id} value={id}>{teams[id]?.name ?? id}</option>)}
          </select>
          <label className="grid gap-1"><span className="eyebrow">Career length: {length} season{length > 1 ? "s" : ""}</span>
            <input type="range" min={1} max={15} value={length} onChange={(e) => setLength(+e.target.value)} />
          </label>
          <button className="btn btn-primary justify-center" disabled={!ok} onClick={start}>Start career</button>
        </div>
      </div>
    );
  }

  const me = drivers[c.driverId];
  const race = nextRace(season);
  const round = race ? season.races.indexOf(race) + 1 : season.races.length;
  const myTeam = lineup(season, round).find((x) => x.driverId === c.driverId)?.teamId ?? null;
  const pos = stats.driverStandings.findIndex((x) => x.id === c.driverId) + 1;
  const d = stats.drivers[c.driverId];
  const r = driverR(season, c.driverId);
  const done = !race;
  const offers = done ? seasonEndOffers(season) : [];
  const finalSeason = c.seasonNumber >= c.totalSeasons;

  const play = () => update((s) => {
    const out = playWeekend(s, dec);
    if (!out) return;
    setLast(`${out.race.name}: ${out.pos ? `P${out.pos}` : out.status}${out.beatMate ? " — ahead of your teammate" : ""}`);
    if (out.replay) setLive({ replay: out.replay, round: s.races.findIndex((x) => x.id === out.race.id) + 1 });
  });
  const skipAhead = (count: number) => { setLive(null); let n = 0; update((s) => { n = simulateAhead(s, count, dec); }); setLast(`Simulated ${n} weekend${n === 1 ? "" : "s"} with your current approach.`); };
  const liveTeam = (id: string) => (live ? lineup(season, live.round).find((x) => x.driverId === id)?.teamId : undefined);
  const nextSeason = (offer: ContractOffer) => {
    const store = useStudio.getState();
    const out = advanceSeason({ season, teamId: offer.teamId, drivers: store.drivers, teams: store.teams, allSeasons: store.seasons });
    out.newDrivers.forEach(store.upsertDriver);
    out.newTeams.forEach(store.upsertTeam);
    applyContract(out.season, season, offer);
    addSeason(out.season);
    navigate({ to: "/seasons/$seasonId/driver-career", params: { seasonId: out.season.id } });
  };
  const historicalNext = hasHistoricalNext(season);

  return (
    <div>
      <PageTitle actions={<button className="btn btn-sm btn-danger" onClick={() => confirm("End this career? The season copy stays.") && update((s) => { delete s.driverMode; })}>End career</button>}>
        {me?.name} — season {c.seasonNumber} / {c.totalSeasons}
      </PageTitle>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-6">
        {[["Team", teams[myTeam ?? ""]?.constructor ?? "—"], ["Championship", pos && stats.completed ? `P${pos}` : "—"], ["Points", d?.points ?? 0], ["Reputation", Math.round(c.reputation)], ["Morale", Math.round(c.morale)], ["Fitness", Math.round(c.fitness)]].map(([l, v]) => (
          <div key={l} className="panel p-3"><div className="eyebrow">{l}</div><div className="num truncate text-xl">{v}</div></div>))}
      </div>
      {live && <div className="mb-4 grid gap-2">
        <div className="flex items-center justify-between"><span className="eyebrow">Your car: <b className="text-foreground">{me?.name}</b></span><button className="btn btn-sm btn-ghost" onClick={() => setLive(null)}>Close viewer</button></div>
        <RaceViewer replay={live.replay} teamOf={liveTeam} />
      </div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <PressPanel season={season} update={update} />
        {!done ? (
          <section className="panel grid content-start gap-3 p-4 text-sm">
            <div className="eyebrow">Round {round} · {race.name}</div>
            <Choice label="Week before the race" value={dec.prep} set={(prep) => setDec({ ...dec, prep })} opts={[["train", "Simulator & gym", "+3 development, −fitness"], ["sponsor", "Sponsor event", "+reputation"], ["rest", "Rest", "+fitness, +morale"]]} />
            <Choice label="Qualifying" value={dec.qualifying} set={(qualifying) => setDec({ ...dec, qualifying })} opts={[["balanced", "Balanced", "Normal lap"], ["attack", "Push to the limit", "Faster, riskier"], ["safe", "Bank a lap", "Slower, fewer mistakes"]]} />
            <Choice label="Race plan" value={dec.race} set={(rp) => setDec({ ...dec, race: rp })} opts={[["balanced", "Balanced", "Standard race"], ["attack", "Attack", "More pace, more risk, tyre wear"], ["defend", "Defend position", "Harder to pass"], ["conserve", "Conserve car & tyres", "Fewer mistakes, less pace"]]} />
            <button className="btn btn-primary justify-center" onClick={play}>Race weekend →</button>
            <div className="grid grid-cols-2 gap-1">
              <button className="btn btn-sm justify-center" onClick={() => skipAhead(3)}>Sim next 3</button>
              <button className="btn btn-sm justify-center" onClick={() => confirm("Simulate the rest of the season with your current approach?") && skipAhead(season.races.length)}>Sim rest of season</button>
            </div>
            {last && <p className="text-xs text-gold">{last}</p>}
          </section>
        ) : (
          <section className="panel grid content-start gap-2 p-4 text-sm">
            <div className="eyebrow">Season finished — P{pos || "—"} with {d?.points ?? 0} pts</div>
            {finalSeason ? <p>Career complete after {c.totalSeasons} season{c.totalSeasons > 1 ? "s" : ""}. Check the driver's Career tab for the full history.</p> : <>
              <p className="text-muted-foreground">{c.preSigned ? "Your deal for next season is signed:" : "Contract offers for next season (better teams need more reputation):"}</p>
              <p className="text-xs text-teal">{historicalNext ? `${season.year + 1} uses the authentic calendar, car rankings and grid.` : `${season.year + 1} is simulated: drivers retire, move up or lose seats, rookies graduate and the calendar rotates.`}</p>
              {offers.map((o) => (
                <button key={o.id} className="btn btn-sm h-auto flex-col items-start gap-0.5 py-2 text-left" onClick={() => nextSeason(o)}>
                  <span className="font-semibold">{teams[o.teamId]?.name ?? o.teamId}{o.teamId === myTeam ? " (stay)" : ""}</span><OfferTerms o={o} />
                </button>))}
            </>}
          </section>
        )}
        <section className="panel grid content-start gap-2 p-4 text-sm">
          <div className="eyebrow">Training — {c.developmentPoints} points ({TRAIN_COST} per upgrade)</div>
          {ATTRS.map(([k, l]) => (
            <div key={k} className="flex items-center justify-between gap-2 border-t pt-2">
              <span>{l} <span className="num text-muted-foreground">{Math.round(r[k])}</span></span>
              <button className="btn btn-sm" disabled={c.developmentPoints < TRAIN_COST || r[k] >= 99} onClick={() => update((s) => { train(s, k); })}>+1</button>
            </div>))}
        </section>
        <ContractPanel season={season} update={update} />
        <PaddockNews season={season} />
        <StatusPanel season={season} teams={teams} drivers={drivers} />
        <RdPanel season={season} update={update} />
        {season.offseason && season.offseason.report.length > 0 && (
          <section className="panel grid content-start gap-1 p-4 text-sm lg:col-span-2">
            <div className="eyebrow">{season.offseason.mode === "historical" ? `${season.year} season — real-world changes` : `Silly season — ${season.year} grid and calendar`}</div>
            {season.offseason.report.map((l, i) => <div key={i} className="border-t pt-1 text-xs">{l}</div>)}
          </section>
        )}
        <section className="panel grid content-start gap-1 p-4 text-sm lg:col-span-2">
          <div className="eyebrow">Career log</div>
          {c.log.slice(0, 20).map((l, i) => <div key={i} className="border-t pt-1 text-xs">{l}</div>)}
        </section>
      </div>
    </div>
  );
}
