import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { ArrowUpRight, Copy, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudio } from "@/lib/f1/store";
import { teamVars } from "@/lib/f1/teamIdentity";
import { computeSeason } from "@/lib/f1/compute";
import { ERA_TEMPLATES, POINTS_PRESETS, presetForYear } from "@/lib/f1/points";
import { build2006 } from "@/lib/f1/seed";
import { uid } from "@/lib/f1/format";
import type { Season } from "@/lib/f1/types";
import { isValidSeason } from "@/lib/f1/aiPreset";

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
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const summaries = useMemo(() => seasons.map((season) => ({ season, stats: computeSeason(season) })), [seasons]);
  const visible = summaries.filter(({ season, stats }) => {
    const matches = `${season.year} ${season.name}`.toLowerCase().includes(search.toLowerCase().trim());
    const complete = stats.total > 0 && stats.completed === stats.total;
    return matches && (filter === "all" || (filter === "complete" ? complete : filter === "active" ? stats.completed > 0 && !complete : stats.completed === 0));
  }).sort((a, b) => sort === "year" ? b.season.year - a.season.year : sort === "name" ? a.season.name.localeCompare(b.season.name) : b.season.createdAt - a.season.createdAt);
  const [mode, setMode] = useState<Mode | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const onImport = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!isValidSeason(data?.season)) {
        alert(data?.teams || data?.drivers ? "This looks like a stats file. Open a season → Simulation → AI stats to import it there." : "That file is not a valid season backup.");
        return;
      }
      const st = useStudio.getState();
      (Array.isArray(data.drivers) ? data.drivers : []).forEach(st.upsertDriver);
      (Array.isArray(data.teams) ? data.teams : []).forEach(st.upsertTeam);
      const s: Season = { ...data.season, id: uid(), createdAt: Date.now() };
      st.addSeason(s);
      st.repair();
      navigate({ to: "/seasons/$seasonId", params: { seasonId: s.id } });
    } catch {
      alert("That file is not a valid season backup.");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <header className="page-title flex flex-wrap items-end justify-between gap-6 !pb-6">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <span className="h-4 w-1 bg-primary" />
            <span className="eyebrow">Season archive</span>
          </div>
          <h1 className="font-display text-4xl font-black uppercase sm:text-6xl">F1 Season Studio</h1>
          <p className="mt-2 text-sm text-muted-foreground">{seasons.length} seasons · {summaries.reduce((sum, item) => sum + item.stats.completed, 0)} races completed</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setMode("custom")}><Plus /> Create Season</Button>
          <Button asChild variant="outline"><Link to="/templates">Season Templates</Link></Button>
          <Button asChild variant="outline"><Link to="/compare">Compare Seasons</Link></Button>
          <Button asChild variant="outline"><Link to="/appearance">Appearance</Link></Button>
          <Button variant="ghost" onClick={() => fileRef.current?.click()}><Upload /> Import JSON</Button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </div>
      </header>

      {mode && <CreateSeason mode={mode} setMode={setMode} onClose={() => setMode(null)} />}

      <div className="mt-7 mb-5 flex flex-wrap items-center gap-3">
        <h2 className="eyebrow mr-auto">Your seasons ({visible.length})</h2>
        <label className="relative w-full sm:w-60">
          <Search size={15} className="absolute left-3 top-3 text-muted-foreground" />
          <input aria-label="Search seasons" className="field h-10 w-full pl-9" placeholder="Search year or name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select aria-label="Season status" className="field h-10" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All seasons</option><option value="active">In progress</option><option value="new">Not started</option><option value="complete">Completed</option>
        </select>
        <select aria-label="Sort seasons" className="field h-10" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="recent">Recently created</option><option value="year">Year: newest first</option><option value="name">Name: A–Z</option>
        </select>
      </div>
      {visible.length === 0 && <div className="border-y py-12 text-center text-muted-foreground">{seasons.length ? "No seasons match your filters." : "No seasons yet."}{seasons.length > 0 && <Button variant="link" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</Button>}</div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map(({ season }) => <SeasonCard key={season.id} season={season} />)}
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
    <div className="panel season-card fade-in flex flex-col p-5 transition-colors hover:border-input" style={done && champ ? teamVars(teams[champ.teamIds.at(-1) ?? ""]) : undefined}>
      <div className="flex items-start justify-between">
        <div>
          <div className="font-display text-5xl font-black leading-none">{season.year}</div>
          <div className="mt-1 text-sm text-muted-foreground">{season.name || "Untitled season"}</div>
        </div>
        <div className="num text-right text-xs text-muted-foreground">
          {st.completed}/{st.total}<div className="eyebrow">{st.total > 0 && st.completed === st.total ? "Completed" : st.completed ? "In progress" : "Not started"}</div>
        </div>
      </div>
      <progress aria-label={`${season.year} race progress`} className="season-progress mt-4 w-full" max={st.total || 1} value={st.completed} />
      <div className="num mt-4 grid grid-cols-3 gap-2 border-y py-2 text-center text-xs">
        <div><div className="text-base">{season.races.length}</div><div className="eyebrow">Races</div></div>
        <div><div className="text-base">{new Set([...season.teamIds]).size}</div><div className="eyebrow">Teams</div></div>
        <div><div className="text-base">{season.entries.length}</div><div className="eyebrow">Drivers</div></div>
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Drivers' {st.completed === st.total && done ? "champion" : "leader"}</dt><dd className="text-gold">{done && champ ? drivers[champ.id]?.name : "—"}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Constructors'</dt><dd>{done && cChamp ? teams[cChamp.id]?.constructor : "—"}</dd></div>
      </dl>
      <div className="mt-5 flex items-center gap-1">
        <Button asChild size="sm"><Link to="/seasons/$seasonId" params={{ seasonId: season.id }}>Open Season <ArrowUpRight /></Link></Button>
        <Button variant="ghost" size="icon" onClick={() => duplicateSeason(season.id)} title="Duplicate season" aria-label={`Duplicate ${season.year}`}><Copy /></Button>
        <Button asChild variant="ghost" size="icon" title="Season settings"><Link aria-label={`Edit ${season.year}`} to="/seasons/$seasonId/settings" params={{ seasonId: season.id }}><Pencil /></Link></Button>
        <Button variant="ghost" size="icon" className="ml-auto hover:text-destructive" title="Delete season" aria-label={`Delete ${season.year}`} onClick={() => confirm(`Delete season ${season.year}?`) && deleteSeason(season.id)}><Trash2 /></Button>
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
