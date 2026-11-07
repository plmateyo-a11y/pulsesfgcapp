import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { computeSeason, resultPoints, teamOf } from "@/lib/f1/compute";
import { useStudio } from "@/lib/f1/store";
import { summarizeRace } from "@/lib/f1/summary.functions";
import type { Race, Season } from "@/lib/f1/types";

/** Builds a plain-text fact sheet from stored data so the AI only reports real results. */
function buildFacts(season: Season, race: Race, round: number, names: (id: string) => string, team: (id: string | null) => string) {
  const before = computeSeason({ ...season, races: season.races.slice(0, round - 1) });
  const after = computeSeason({ ...season, races: season.races.slice(0, round) });
  const posOf = (list: { id: string }[], id: string) => list.findIndex((x) => x.id === id) + 1;
  const lines = [`${season.year} ${race.name} (round ${round} of ${season.races.length}) at ${race.circuit}.`, "Race classification:"];
  race.results.forEach((r, i) => {
    const pts = resultPoints(season, race, r, i, "results");
    lines.push(`P${i + 1} ${names(r.driverId)} (${team(teamOf(season, r.driverId, round))}) grid ${r.grid ?? "?"}, ${r.status}${r.reason ? ` (${r.reason})` : ""}${r.time ? `, ${r.time}` : ""}${r.fastestLap ? ", fastest lap" : ""}, +${pts} pts`);
  });
  lines.push("Drivers' championship after this race (position, points, change):");
  after.driverStandings.slice(0, 10).forEach((d, i) => {
    const b = before.drivers[d.id];
    const pb = b ? posOf(before.driverStandings, d.id) : 0;
    lines.push(`${i + 1}. ${names(d.id)} ${d.points} pts (was P${pb || "-"} on ${b?.points ?? 0})`);
  });
  lines.push("Constructors after this race:");
  after.teamStandings.slice(0, 5).forEach((t, i) => lines.push(`${i + 1}. ${team(t.id)} ${t.points} pts (was ${before.teams[t.id]?.points ?? 0})`));
  return lines.join("\n");
}

export function RaceSummary({ season, race, round, onSave }: { season: Season; race: Race; round: number; onSave: (s: string) => void }) {
  const drivers = useStudio((s) => s.drivers);
  const teams = useStudio((s) => s.teams);
  const run = useServerFn(summarizeRace);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const hasResults = race.results.length > 0;

  const generate = async () => {
    setBusy(true); setErr(null);
    try {
      const facts = buildFacts(season, race, round, (id) => drivers[id]?.name ?? id, (id) => (id ? teams[id]?.constructor ?? id : "no team"));
      const res = await run({ data: { facts } });
      if (res.summary) onSave(res.summary); else setErr(res.error);
    } catch {
      setErr("Couldn't reach the AI. Please try again.");
    } finally { setBusy(false); }
  };

  return (
    <div className="panel mb-4 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="eyebrow">Race report</span>
        <button className="btn btn-sm" onClick={generate} disabled={busy || !hasResults}>
          <Sparkles size={13} /> {busy ? "Writing…" : race.summary ? "Rewrite" : "Write summary"}
        </button>
      </div>
      {race.summary ? <div className="space-y-2 text-sm leading-relaxed">{race.summary.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
        : <p className="text-sm text-muted-foreground">{hasResults ? "No summary yet — let the AI write one from this race's results." : "Enter race results first to get a summary."}</p>}
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
    </div>
  );
}
