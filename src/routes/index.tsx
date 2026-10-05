import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { Copy, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { computeSeason } from "@/lib/f1/compute";
import { ERA_TEMPLATES, POINTS_PRESETS, presetForYear } from "@/lib/f1/points";
import { build2006 } from "@/lib/f1/seed";
import { uid } from "@/lib/f1/format";
import type { Season } from "@/lib/f1/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "F1 Season Studio — Create. Simulate. Analyze." },
      { name: "description", content: "Build, edit and analyze custom or historical Formula 1 seasons with live standings, statistics and result graphics." },
      { property: "og:title", content: "F1 Season Studio" },
      { property: "og:description", content: "Build custom Formula 1 seasons with live standings, statistics and result graphics." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

type Mode = "blank" | "historical" | "custom";

function Dashboard() {
  const seasons = useStudio((s) => s.seasons);
  const [mode, setMode] = useState<Mode | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const onImport = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      const st = useStudio.getState();
      (data.drivers ?? []).forEach(st.upsertDriver);
      (data.teams ?? []).forEach(st.upsertTeam);
      const s: Season = { ...data.season, id: uid(), createdAt: Date.now() };
      st.addSeason(s);
      navigate({ to: "/seasons/$seasonId", params: { seasonId: s.id } });
    } catch {
      alert("That file is not a valid season backup.");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-14">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b pb-10">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <span className="h-4 w-1 bg-primary" />
            <span className="eyebrow">Season editor · Statistics · Graphics</span>
          </div>
          <h1 className="font-display text-6xl font-black uppercase tracking-tight md:text-7xl">F1 Season Studio</h1>
          <p className="mt-2 font-display text-2xl uppercase tracking-widest text-muted-foreground">Create. Simulate. Analyze.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={() => setMode("custom")}><Plus size={14} /> Create Season</button>
          <button className="btn" onClick={() => setMode("historical")}>Browse Templates</button>
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import JSON</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
      </header>

      {mode && <CreateSeason mode={mode} setMode={setMode} onClose={() => setMode(null)} />}

      <div className="mt-10 mb-4 flex items-baseline justify-between">
        <h2 className="eyebrow">Your seasons ({seasons.length})</h2>
      </div>
      {seasons.length === 0 && <p className="text-muted-foreground">No seasons yet — create one to get started.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...seasons].sort((a, b) => b.createdAt - a.createdAt).map((s) => <SeasonCard key={s.id} season={s} />)}
      </div>
    </div>
  );
}

function SeasonCard({ season }: { season: Season }) {
  const { drivers, teams, deleteSeason, duplicateSeason } = useStudio();
  const st = useMemo(() => computeSeason(season), [season]);
  const champ = st.driverStandings[0];
  const cChamp = st.teamStandings[0];
  const done = st.completed > 0;
  return (
    <div className="panel fade-in flex flex-col p-4 transition-colors hover:border-input">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-display text-5xl font-black leading-none">{season.year}</div>
          <div className="mt-1 text-sm text-muted-foreground">{season.name || "Untitled season"}</div>
        </div>
        <div className="num text-right text-xs text-muted-foreground">
          {st.completed}/{st.total}<div className="eyebrow">races done</div>
        </div>
      </div>
      <div className="num mt-4 grid grid-cols-3 gap-2 border-y py-2 text-center text-xs">
        <div><div className="text-base">{season.races.length}</div><div className="eyebrow">Races</div></div>
        <div><div className="text-base">{new Set([...season.teamIds]).size}</div><div className="eyebrow">Teams</div></div>
        <div><div className="text-base">{season.entries.length}</div><div className="eyebrow">Drivers</div></div>
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Drivers' {st.completed === st.total && done ? "champion" : "leader"}</dt><dd className="text-gold">{done && champ ? drivers[champ.id]?.name : "—"}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Constructors'</dt><dd>{done && cChamp ? teams[cChamp.id]?.constructor : "—"}</dd></div>
      </dl>
      <div className="mt-4 flex gap-1">
        <Link to="/seasons/$seasonId" params={{ seasonId: season.id }} className="btn btn-primary btn-sm">Open Season</Link>
        <button className="btn btn-sm" onClick={() => duplicateSeason(season.id)} title="Duplicate"><Copy size={12} /> Duplicate</button>
        <Link to="/seasons/$seasonId/settings" params={{ seasonId: season.id }} className="btn btn-sm btn-ghost"><Pencil size={12} /> Edit</Link>
        <button className="btn btn-sm btn-ghost btn-danger ml-auto" onClick={() => confirm(`Delete season ${season.year}?`) && deleteSeason(season.id)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

function CreateSeason({ mode, setMode, onClose }: { mode: Mode; setMode: (m: Mode) => void; onClose: () => void }) {
  const { addSeason, seasons } = useStudio();
  const navigate = useNavigate();
  const [year, setYear] = useState(new Date().getFullYear() + 1);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("Modern F1");
  const [rounds, setRounds] = useState(10);
  const [copyFrom, setCopyFrom] = useState("");

  const create = (s: Season) => {
    addSeason(s);
    navigate({ to: "/seasons/$seasonId", params: { seasonId: s.id } });
  };
  const base = (y: number, points = presetForYear(y)): Season => ({
    id: uid(), year: y, name, teamIds: [], entries: [], races: [], transfers: [], points, notes: "", createdAt: Date.now(),
  });

  const submit = () => {
    const s = base(year, mode === "custom" ? structuredClone(POINTS_PRESETS[preset]) : presetForYear(year));
    if (mode === "custom") {
      for (let i = 0; i < rounds; i++)
        s.races.push({ id: uid(), name: `Round ${i + 1} Grand Prix`, circuit: "", country: "", date: "", sprint: false, status: "scheduled", results: [], sprintResults: [], quali: [], notes: "" });
      const src = seasons.find((x) => x.id === copyFrom);
      if (src) {
        s.teamIds = [...src.teamIds];
        s.entries = src.entries.map((e) => ({ ...e }));
      }
    }
    create(s);
  };

  return (
    <div className="panel fade-in mt-8 p-5">
      <div className="mb-4 flex items-center gap-1 border-b pb-3">
        {(["blank", "historical", "custom"] as Mode[]).map((m) => (
          <button key={m} className={`btn btn-sm ${mode === m ? "" : "btn-ghost"}`} onClick={() => setMode(m)}>
            {m === "blank" ? "Blank season" : m === "historical" ? "Historical template" : "Custom season"}
          </button>
        ))}
        <button className="btn btn-ghost btn-sm ml-auto" onClick={onClose}><X size={14} /></button>
      </div>

      {mode === "historical" ? (
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <button className="panel p-3 text-left hover:border-primary" onClick={() => create({ ...build2006(), id: uid(), createdAt: Date.now() })}>
            <div className="font-display text-3xl font-black">2006</div>
            <div className="text-xs text-gold">Full sample data</div>
            <div className="mt-1 text-xs text-muted-foreground">18 races, 11 teams, results & transfers</div>
          </button>
          {ERA_TEMPLATES.map((e) => (
            <button key={e.label} className="panel p-3 text-left hover:border-primary" onClick={() => create({ ...base(e.year), name: `${e.label} rules` })}>
              <div className="font-display text-3xl font-black">{e.label}</div>
              <div className="text-xs text-muted-foreground">Era scoring: {presetForYear(e.year).race.join("-")}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1"><span className="eyebrow">Year</span><input className="field w-28 num" type="number" value={year} onChange={(e) => setYear(+e.target.value)} /></label>
          <label className="grid gap-1"><span className="eyebrow">Season name (optional)</span><input className="field w-64" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Alternate 2027" /></label>
          {mode === "custom" && (
            <>
              <label className="grid gap-1"><span className="eyebrow">Points system</span>
                <select className="field" value={preset} onChange={(e) => setPreset(e.target.value)}>{Object.keys(POINTS_PRESETS).map((k) => <option key={k}>{k}</option>)}</select></label>
              <label className="grid gap-1"><span className="eyebrow">Rounds</span><input className="field w-20 num" type="number" min={0} value={rounds} onChange={(e) => setRounds(+e.target.value)} /></label>
              <label className="grid gap-1"><span className="eyebrow">Copy lineup from</span>
                <select className="field" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
                  <option value="">— none —</option>{seasons.map((s) => <option key={s.id} value={s.id}>{s.year} {s.name}</option>)}</select></label>
            </>
          )}
          <button className="btn btn-primary" onClick={submit}><Plus size={14} /> Create</button>
        </div>
      )}
    </div>
  );
}
