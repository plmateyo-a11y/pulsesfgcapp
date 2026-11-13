import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronLeft, Copy, Eye, Play, Search } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { DECADES, libraryItems, searchNorm, type LibraryItem } from "@/lib/f1/library";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Season Templates — F1 Season Studio" },
      { name: "description", content: "Official Formula 1 season templates by decade with real grids, calendars and points systems." },
      { property: "og:title", content: "Season Templates — F1 Season Studio" },
      { property: "og:description", content: "Load an official F1 season grid and calendar, then rewrite history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const items = useMemo(libraryItems, []);
  const [decade, setDecade] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const navigate = useNavigate();
  const shown = items.filter((i) => (!decade || String(i.year).startsWith(decade.slice(0, 3))) && (!q || searchNorm(q).split(/\s+/).every((w) => i.search.includes(w))));
  const use = (it: LibraryItem, copy = false) => {
    const st = useStudio.getState();
    const b = it.build(st.drivers, st.teams);
    b.drivers.forEach((d) => !st.drivers[d.id] && st.upsertDriver(d));
    b.teams.forEach((t) => !st.teams[t.id] && st.upsertTeam(t));
    if (copy) b.season.name = `${it.year} — alternate history`;
    st.addSeason(b.season);
    navigate({ to: "/seasons/$seasonId", params: { seasonId: b.season.id } });
  };
  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <Link to="/" className="mb-3 inline-flex items-center text-xs text-muted-foreground hover:text-foreground"><ChevronLeft size={14} /> Dashboard</Link>
      <h1 className="font-display text-5xl font-black uppercase">Season Templates</h1>
      <p className="mt-1 text-sm text-muted-foreground">Official grids and calendars. Loading a template creates your own copy — the original never changes.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b pb-4">
        <button className={`btn btn-sm ${!decade ? "btn-primary" : ""}`} onClick={() => setDecade(null)}>All</button>
        {DECADES.map((d) => <button key={d} className={`btn btn-sm ${decade === d ? "btn-primary" : ""}`} onClick={() => setDecade(d)}>{d}–{d === "2020" ? "present" : +d + 9}</button>)}
        <label className="relative ml-auto"><Search size={14} className="absolute left-2 top-2.5 text-muted-foreground" />
          <input className="field w-64 pl-7" placeholder="Search year, driver, team, champion" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {!shown.length && <p className="mt-8 text-sm text-muted-foreground">{decade && !q ? "Templates for this decade are coming next." : "No templates match."}</p>}
      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((it) => (
          <div key={it.key} className={`panel p-4 ${open === it.key ? "md:col-span-2 xl:col-span-3" : ""}`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-display text-5xl font-black leading-none">{it.year}</div>
                {it.series && <div className="eyebrow mt-1 text-teal">{it.series}</div>}
                <div className="num mt-2 text-xs text-muted-foreground">{it.teams} teams · {it.drivers} drivers · {it.races} races{it.hasResults ? " · full results" : ""}</div>
              </div>
              <div className="text-right text-sm">
                <div className="eyebrow">Champion</div><div className="text-gold">{it.champion ?? "In progress"}</div>
                <div className="eyebrow mt-1">Constructor</div><div>{it.constructorChampion ?? "—"}</div>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button className="btn btn-primary btn-sm" onClick={() => use(it)}><Play size={12} /> Use template</button>
              <button className="btn btn-sm" onClick={() => setOpen(open === it.key ? null : it.key)}><Eye size={12} /> {open === it.key ? "Hide" : "View season"}</button>
              <button className="btn btn-sm" onClick={() => use(it, true)}><Copy size={12} /> Duplicate</button>
            </div>
            {open === it.key && (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <div className="eyebrow mb-1">Grid</div>
                  <table className="data-table"><tbody>{it.grid.map((g) => (
                    <tr key={g.team}><td><span className="mr-2 inline-block h-3 w-1 align-middle" style={{ background: g.color }} />{g.team}</td><td className="text-muted-foreground">{g.engine}</td><td>{g.drivers.join(", ")}</td></tr>))}</tbody></table>
                  <p className="mt-2 text-xs text-muted-foreground">Qualifying: {it.qualiFormat}<br />Race: {it.raceFormat}</p>
                </div>
                <div>
                  <div className="eyebrow mb-1">Calendar</div>
                  <table className="data-table"><tbody>{it.calendar.map((r, i) => (
                    <tr key={i} className={r.cancelled ? "opacity-50" : ""}><td className="num text-muted-foreground">{r.date}</td><td>{r.name}{r.sprint ? " · Sprint" : ""}{r.cancelled ? " · Cancelled" : ""}</td></tr>))}</tbody></table>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
