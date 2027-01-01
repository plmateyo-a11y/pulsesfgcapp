import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Copy, Download, Save, Trash2 } from "lucide-react";
import { isRaceDone, teamOf } from "@/lib/f1/compute";
import { championshipDuel, startingGrid, weekendRecap } from "@/lib/f1/broadcast";
import { ChampionshipDuelCard, StartingGridCard, WeekendRecapCard } from "@/components/f1/BroadcastCards";
import { SeasonPoster, type PosterRow, type SilhouettePose } from "@/components/f1/SeasonPoster";
import { useSeasonData } from "@/lib/f1/hooks";
import { useStudio } from "@/lib/f1/store";
import { PageTitle, Empty } from "@/components/f1/bits";
import { Flag } from "@/components/f1/bits";
import { ResultGraphic, type GraphicItem } from "@/components/f1/ResultGraphic";
import { F1_FONT, F1_FONT_CSS, downloadFile, embeddedFontCss, flagDataUrl, svgToDataUrl, ordinal, qualiLabel, uid } from "@/lib/f1/format";
import { DEFAULT_GRAPHIC } from "@/lib/f1/seed";
import type { GraphicSettings, Race, Status } from "@/lib/f1/types";

export const Route = createFileRoute("/seasons/$seasonId/graphics")({
  head: () => ({ meta: [{ title: "Result graphics — F1 Season Studio" }, { name: "description", content: "Generate portrait result graphics from season data." }, { property: "og:title", content: "Result graphics — F1 Season Studio" }, { property: "og:description", content: "Generate portrait result graphics from season data." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Graphics,
});

type Mode = "driver" | "team" | "season";
type Session = "race" | "quali";
type Card = "results" | "grid" | "duel" | "recap" | "poster";
const CARDS: [Card, string][] = [["poster", "Season poster"], ["results", "Results"], ["grid", "Starting grid"], ["duel", "Title duel"], ["recap", "Weekend recap"]];
/** Qualifying position: order of the stored qualifying sheet, falling back to the race grid. */
function qualiPos(race: Race, driverId: string): number | null {
  const qi = race.quali.findIndex((q) => q.driverId === driverId);
  if (qi >= 0) return qi + 1;
  return race.results.find((x) => x.driverId === driverId)?.grid ?? null;
}
function customFontCss(s: GraphicSettings) {
  return s.customFont ? `@font-face{font-family:"${s.customFont.name}";src:url(${s.customFont.data});font-weight:100 900;}` : "";
}
const FONTS = [F1_FONT, "Barlow Condensed", "Titillium Web", "JetBrains Mono"];
const SIZES: [string, number, number][] = [["Portrait 4:5", 1080, 1350], ["Story 9:16", 1080, 1920], ["Square", 1080, 1080], ["Tall 2:3", 1000, 1500]];

function toneOf(pos: number | null, status: Status | null): GraphicItem["tone"] {
  if (status && status !== "FIN") return "dnf";
  return pos === 1 ? "gold" : pos === 2 ? "silver" : pos === 3 ? "bronze" : "other";
}
const labelOf = (pos: number | null, status: Status | null) => (status && status !== "FIN" ? status : pos ? ordinal(pos) : "—");
type QualiFormat = NonNullable<GraphicSettings["qualiFormat"]>;
/** Qualifying position written the way the user picked: Q3, P3 or 3rd. */
const QUALI_FORMATS: [QualiFormat, string][] = [["q", "Q-"], ["p", "P-"], ["ordinal", "-th"]];
const readFile = (f: File) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(f); });

function Graphics() {
  const { seasonId } = Route.useParams();
  const { season, stats, drivers, teams } = useSeasonData(seasonId);
  const { templates, saveTemplate, deleteTemplate, upsertTeam } = useStudio();
  const [mode, setMode] = useState<Mode>("driver");
  const [session, setSession] = useState<Session>("race");
  const [copied, setCopied] = useState(false);
  const [target, setTarget] = useState("");
  const first = templates.find((t) => t.id === "tpl-f1") ?? templates[0];
  const [s, setS] = useState<GraphicSettings>(first?.settings ?? DEFAULT_GRAPHIC);
  const [tplId, setTplId] = useState(first?.id ?? "");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [driverLogo, setDriverLogo] = useState<string>();
  const [title, setTitle] = useState("");
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [flags, setFlags] = useState<Record<string, string>>({});
  const [card, setCard] = useState<Card>("results");
  const [raceId, setRaceId] = useState("");
  const [duelA, setDuelA] = useState("");
  const [duelB, setDuelB] = useState("");
  const [gridCars, setGridCars] = useState(20);
  const [pose, setPose] = useState<SilhouettePose>("arms-wide");
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const photoKey = `${mode}:${target}`;
  const photo = photos[photoKey];
  const countryKey = season?.races.map((r) => r.country).join(",") ?? "";
  useEffect(() => {
    const codes = [...new Set(countryKey.split(",").filter(Boolean))];
    Promise.all(codes.map(async (c) => [c, await flagDataUrl(c)] as const)).then((e) => setFlags(Object.fromEntries(e)));
  }, [countryKey]);

  useEffect(() => {
    if (!stats) return;
    if (mode === "driver" && !stats.drivers[target]) setTarget(stats.driverStandings[0]?.id ?? "");
    if (mode === "team" && !stats.teams[target]) setTarget(stats.teamStandings[0]?.id ?? "");
  }, [mode, stats, target]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(el.clientWidth / s.width, 760 / s.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [s.width, s.height]);

  const items: GraphicItem[] = useMemo(() => {
    if (!season || !stats) return [];
    const races = season.races.filter((r) => !excluded.has(r.id) && r.status !== "cancelled" && (session === "quali" ? r.quali.length || r.results.length : r.results.length));
    if (session === "quali" && mode !== "season") {
      const out: GraphicItem[] = [];
      season.races.forEach((r, i) => {
        if (!races.includes(r)) return;
        const ids = mode === "driver" ? [target] : season.entries.map((e) => e.driverId).filter((d) => teamOf(season, d, i + 1) === target);
        const ps = ids.map((d) => qualiPos(r, d)).filter((p): p is number => p != null);
        if (!ps.length) return;
        const pos = Math.min(...ps);
        out.push({ key: r.id, flag: flags[r.country] ?? "", label: qualiLabel(pos, s.qualiFormat), tone: toneOf(pos, null) });
      });
      return out;
    }
    if (session === "quali") return races.map((r) => { const id = r.quali[0]?.driverId ?? r.results.find((x) => x.grid === 1)?.driverId; return { key: r.id, flag: flags[r.country] ?? "", label: (drivers[id ?? ""]?.name.split(" ").pop() ?? "?").toUpperCase(), tone: "gold" as const }; });
    if (mode === "driver") {
      const d = stats.drivers[target];
      if (!d) return [];
      return d.history.filter((h) => h.status && races.some((r) => r.id === h.raceId))
        .map((h) => ({ key: h.raceId, flag: flags[h.country] ?? "", label: labelOf(h.pos, h.status), tone: toneOf(h.pos, h.status) }));
    }
    if (mode === "team") {
      const t = stats.teams[target];
      if (!t) return [];
      return t.perRace.filter((p) => races.some((r) => r.id === p.raceId)).map((p) => {
        const r = season.races.find((x) => x.id === p.raceId)!;
        return { key: p.raceId, flag: flags[r.country] ?? "", label: labelOf(p.best, p.status), tone: toneOf(p.best, p.status) };
      });
    }
    return races.map((r) => ({ key: r.id, flag: flags[r.country] ?? "", label: (drivers[r.results[0].driverId]?.name.split(" ").pop() ?? "?").toUpperCase(), tone: "gold" as const }));
  }, [season, stats, mode, session, target, excluded, drivers, flags, s.qualiFormat]);

  // Broadcast cards: the race they describe, and their data.
  const cardRaces = useMemo(() => (season ? season.races.filter((r) => r.status !== "cancelled" && (card === "grid" ? r.quali.length || r.results.length : isRaceDone(r))) : []), [season, card]);
  const cardRace = cardRaces.find((r) => r.id === raceId) ?? cardRaces[cardRaces.length - 1];
  const gridSlots = useMemo(() => (season && cardRace ? startingGrid(season, cardRace) : []), [season, cardRace]);
  const recap = useMemo(() => (season && cardRace ? weekendRecap(season, cardRace) : null), [season, cardRace]);
  const duel = useMemo(() => (season && stats ? championshipDuel(season, stats, duelA || undefined, duelB || undefined) : null), [season, stats, duelA, duelB]);

  if (!season || !stats) return null;
  const autoTitle = mode === "driver" ? drivers[target]?.name ?? "" : mode === "team" ? teams[target]?.constructor ?? "" : (session === "quali" ? "Pole sitters" : "Race winners");
  const finalTitle = title || (mode !== "season" && session === "quali" ? `${autoTitle} · Qualifying` : autoTitle);
  const list = mode === "driver" ? stats.driverStandings.map((d) => d.id) : stats.teamStandings.map((t) => t.id);
  const step = (dir: number) => { const i = list.indexOf(target); if (list.length) setTarget(list[(i + dir + list.length) % list.length]); };
  const sub = mode === "driver" ? `${stats.drivers[target]?.points ?? 0} pts · P${stats.driverStandings.findIndex((x) => x.id === target) + 1} in championship`
    : mode === "team" ? `${stats.teams[target]?.points ?? 0} pts · P${stats.teamStandings.findIndex((x) => x.id === target) + 1} constructors`
    : `${stats.completed} races · Champion ${drivers[stats.driverStandings[0]?.id]?.name ?? "—"}`;
  const logo = mode === "team" ? teams[target]?.logo : mode === "driver" ? driverLogo ?? teams[stats.drivers[target]?.teamIds.at(-1) ?? ""]?.logo : undefined;
  const posterTeamId = mode === "team" ? target : teamOf(season, target, season.races.length || 1) ?? stats.drivers[target]?.teamIds.at(-1);
  const posterTeam = teams[posterTeamId ?? ""];
  const posterRows: PosterRow[] = items.map((item) => {
    const round = season.races.findIndex((r) => r.id === item.key) + 1;
    const race = season.races[round - 1];
    if (!race || session !== "race" || !race.sprint) return item;
    const sprint = race.sprintResults.map((result, i) => ({ result, pos: i + 1 })).filter(({ result }) => mode === "driver" ? result.driverId === target : teamOf(season, result.driverId, round) === target);
    const best = sprint.find(({ result }) => result.status === "FIN") ?? sprint[0];
    return best ? { ...item, sprint: { label: labelOf(best.pos, best.result.status), tone: toneOf(best.pos, best.result.status) } } : item;
  });
  const posterPosition = (mode === "team" ? stats.teamStandings : stats.driverStandings).findIndex((x) => x.id === target) + 1;
  const posterPoints = mode === "team" ? stats.teams[target]?.points ?? 0 : stats.drivers[target]?.points ?? 0;
  const set = (p: Partial<GraphicSettings>) => setS((x) => ({ ...x, ...p }));
  const fname = `${season.year}-${card === "results" ? "" : `${card}-`}${(finalTitle).replace(/\s+/g, "-").toLowerCase() || "graphic"}`;

  const exportImg = async (kind: "png" | "jpg" | "svg" | "clip") => {
    const node = svgRef.current;
    if (!node) return;
    const fontEmbedCSS = await embeddedFontCss();
    const clone = node.cloneNode(true) as SVGSVGElement;
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
    style.textContent = fontEmbedCSS + customFontCss(s);
    clone.insertBefore(style, clone.firstChild);
    const xml = new XMLSerializer().serializeToString(clone);
    if (kind === "svg") return downloadFile(`${fname}.svg`, xml, "image/svg+xml");
    try {
      const img = new Image();
      img.src = svgToDataUrl(xml);
      await img.decode();
      await new Promise((r) => setTimeout(r, 150));
      const canvas = document.createElement("canvas");
      canvas.width = s.width; canvas.height = s.height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = s.bg; ctx.fillRect(0, 0, s.width, s.height);
      ctx.drawImage(img, 0, 0, s.width, s.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, kind !== "jpg" ? "image/png" : "image/jpeg", 0.95));
      if (blob && kind === "clip") { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); setCopied(true); setTimeout(() => setCopied(false), 1500); }
      else if (blob) downloadFile(`${fname}.${kind}`, blob);
    } catch (e) { console.error(e); alert("Export failed — try SVG instead."); }
  };

  return (
    <div>
      <PageTitle actions={<>
        <button className="btn btn-primary" onClick={() => exportImg("png")}><Download size={14} /> PNG</button>
        <button className="btn" onClick={() => exportImg("jpg")}>JPG</button>
        <button className="btn" onClick={() => exportImg("svg")}>SVG</button>
        <button className="btn" onClick={() => exportImg("clip")}><Copy size={14} /> {copied ? "Copied!" : "Copy image"}</button>
      </>}>Broadcast graphics</PageTitle>
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4 text-sm">
          <Group label="Card">
            <div className="grid grid-cols-2 gap-1">{CARDS.map(([k, l]) => <button key={k} className={`btn btn-sm justify-center ${card === k ? "btn-primary" : ""}`} onClick={() => { setCard(k); if (k === "poster") { if (mode === "season") setMode("driver"); setS((x) => ({ ...x, width: 1080, height: 1080 })); } }} aria-pressed={card === k}>{l}</button>)}</div>
            {card !== "results" && card !== "poster" && card !== "duel" && <select className="field w-full" aria-label="Race" value={cardRace?.id ?? ""} onChange={(e) => setRaceId(e.target.value)}>{cardRaces.map((r) => <option key={r.id} value={r.id}>R{season.races.indexOf(r) + 1} · {r.name}</option>)}</select>}
            {card === "grid" && <label className="grid gap-1"><span className="flex justify-between text-xs text-muted-foreground">Cars shown<span className="num">{Math.min(gridCars, gridSlots.length || gridCars)}</span></span><input type="range" min={2} max={Math.max(2, gridSlots.length || 20)} step={2} value={gridCars} onChange={(e) => setGridCars(+e.target.value)} /></label>}
            {card === "duel" && stats.driverStandings.length > 1 && <div className="grid gap-1">
              <select className="field w-full" aria-label="Driver A" value={duel?.a.driverId ?? ""} onChange={(e) => setDuelA(e.target.value)}>{stats.driverStandings.map((d) => <option key={d.id} value={d.id}>{drivers[d.id]?.name}</option>)}</select>
              <select className="field w-full" aria-label="Driver B" value={duel?.b.driverId ?? ""} onChange={(e) => setDuelB(e.target.value)}>{stats.driverStandings.map((d) => <option key={d.id} value={d.id}>{drivers[d.id]?.name}</option>)}</select>
            </div>}
            {card !== "results" && card !== "poster" && <input className="field w-full" placeholder="Custom title" value={title} onChange={(e) => setTitle(e.target.value)} />}
          </Group>
          {(card === "results" || card === "poster") && <Group label="Subject">
            <div className="flex gap-1">{(card === "poster" ? ["driver", "team"] as Mode[] : ["driver", "team", "season"] as Mode[]).map((m) => <button key={m} className={`btn btn-sm flex-1 ${mode === m ? "btn-primary" : ""}`} onClick={() => setMode(m)}>{m === "season" ? "Season" : m === "driver" ? "Driver" : "Team"}</button>)}</div>
            <div className="flex gap-1">{(["race", "quali"] as Session[]).map((m) => <button key={m} className={`btn btn-sm flex-1 ${session === m ? "btn-primary" : ""}`} onClick={() => setSession(m)}>{m === "race" ? "Race results" : "Qualifying"}</button>)}</div>
            {session === "quali" && mode !== "season" && <div className="flex gap-1">{QUALI_FORMATS.map(([f, l]) => <button key={f} className={`btn btn-sm flex-1 ${s.qualiFormat === f || (!s.qualiFormat && f === "q") ? "btn-primary" : ""}`} onClick={() => set({ qualiFormat: f })}>{l}</button>)}</div>}
            {mode !== "season" && <div className="flex gap-1"><button className="btn btn-sm" title="Previous" aria-label="Previous" onClick={() => step(-1)}><ChevronLeft size={12} /></button><select aria-label="Graphic subject" className="field min-w-0 flex-1" value={target} onChange={(e) => setTarget(e.target.value)}>
              {mode === "driver" ? stats.driverStandings.map((d) => <option key={d.id} value={d.id}>{drivers[d.id]?.name}</option>)
                : stats.teamStandings.map((t) => <option key={t.id} value={t.id}>{teams[t.id]?.constructor}</option>)}</select><button className="btn btn-sm" title="Next" aria-label="Next" onClick={() => step(1)}><ChevronRight size={12} /></button></div>}
            <input className="field w-full" placeholder={`Title: ${autoTitle}`} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Group>}
          {card === "poster" && <Group label="Poster artwork">
            <p className="text-xs text-muted-foreground">{mode === "team" ? "Your team's colours and logo fill the artwork panel." : "Upload a driver photo, or choose a black racing-suit silhouette over team colours."}</p>
            <Upload label={mode === "team" ? "Team artwork" : "Driver photo"} on={async (f) => { const data = await readFile(f); setPhotos((x) => ({ ...x, [photoKey]: data })); }} />
            {photo && <button className="btn btn-sm" onClick={() => setPhotos((x) => { const next = { ...x }; delete next[photoKey]; return next; })}>Remove artwork</button>}
            {mode === "driver" && !photo && <label className="grid gap-1 text-xs">Silhouette pose<select aria-label="Silhouette pose" className="field w-full" value={pose} onChange={(e) => setPose(e.target.value as SilhouettePose)}><option value="arms-wide">Arms wide celebration</option><option value="fist-raised">Fist raised victory</option><option value="hands-on-hips">Hands on hips</option></select></label>}
            <p className="text-xs text-muted-foreground">Two results columns, sprint results, and championship totals use your season data. No watermark or navigation appears on the poster.</p>
          </Group>}
          <Group label="Graphic preset (font, size, style, colours)">
            <div className="flex gap-1">
              <select className="field flex-1" value={tplId} onChange={(e) => { setTplId(e.target.value); const t = templates.find((x) => x.id === e.target.value); if (t) setS(t.settings); }}>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              <button className="btn btn-sm" title="Save changes to template" onClick={() => { const t = templates.find((x) => x.id === tplId); if (t) saveTemplate({ ...t, settings: s }); }}><Save size={12} /></button>
              <button className="btn btn-sm btn-danger" title="Delete template" onClick={() => { if (templates.length > 1 && confirm("Delete template?")) { deleteTemplate(tplId); setTplId(templates[0].id); } }}><Trash2 size={12} /></button>
            </div>
            <button className="btn btn-sm w-full justify-center" onClick={() => { const name = prompt("Preset name", "My preset"); if (name) { const id = uid(); saveTemplate({ id, name, settings: s }); setTplId(id); } }}>Save current settings as new preset</button>
          </Group>
          <Group label="Layout">
            <div className="flex gap-1">{[1, 2].map((c) => <button key={c} className={`btn btn-sm flex-1 ${s.columns === c ? "btn-primary" : ""}`} onClick={() => set({ columns: c as 1 | 2 })}>{c} column{c > 1 ? "s" : ""}</button>)}</div>
            <select className="field w-full" aria-label="Graphic size" value={`${s.width}x${s.height}`} onChange={(e) => { const [w, h] = e.target.value.split("x").map(Number); set({ width: w, height: h }); }}>
              {SIZES.map(([l, w, h]) => <option key={l} value={`${w}x${h}`}>{l} — {w}×{h}</option>)}
              {!SIZES.some(([, w, h]) => w === s.width && h === s.height) && <option value={`${s.width}x${s.height}`}>Custom {s.width}×{s.height}</option>}</select>
            <div className="flex gap-2"><Num label="W" v={s.width} on={(width) => set({ width })} /><Num label="H" v={s.height} on={(height) => set({ height })} /></div>
            <Range label="Year size" v={s.yearScale} on={(yearScale) => set({ yearScale })} />
            <Range label="Row size / spacing" v={s.rowScale} on={(rowScale) => set({ rowScale })} />
            <div className="flex gap-2">
              <select className="field flex-1" value={s.yearAlign} onChange={(e) => set({ yearAlign: e.target.value as "left" })}><option value="left">Year left</option><option value="right">Year right</option></select>
              <select className="field flex-1" value={s.logoPosition} onChange={(e) => set({ logoPosition: e.target.value as "right" })}><option value="right">Logo right</option><option value="left">Logo left</option><option value="none">No logo</option></select>
            </div>
          </Group>
          <Group label="Style">
            <select className="field w-full" value={s.style ?? "classic"} onChange={(e) => set({ style: e.target.value as GraphicSettings["style"] })}>{["classic", "minimal", "bars", "numbered"].map((f) => <option key={f} value={f}>Style: {f}</option>)}</select>
            <select className="field w-full" value={s.font} onChange={(e) => set({ font: e.target.value })}>{[...FONTS, ...(s.customFont ? [s.customFont.name] : [])].map((f) => <option key={f}>{f}</option>)}</select>
            <style>{F1_FONT_CSS + customFontCss(s)}</style>
            <Upload label="Licensed font file (e.g. Formula1 Display)" on={async (f) => { const name = f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "); set({ customFont: { name, data: await readFile(f) }, font: name }); }} />
            <p className="text-[0.7rem] text-muted-foreground">The official F1 typefaces are owned by Formula One and can't be bundled. If you hold a licence, upload the .ttf/.otf/.woff file — it's used in the preview and embedded in exports. Saved with the template.</p>
            <div className="grid grid-cols-4 gap-2">
              {([["bg", "Background"], ["shape", "Shapes"], ["accent", "Accent"], ["other", "Text"], ["gold", "1st"], ["silver", "2nd"], ["bronze", "3rd"], ["dnf", "DNF"]] as const).map(([k, l]) => (
                <label key={k} className="grid gap-1 text-center"><input type="color" className="h-7 w-full cursor-pointer rounded border bg-transparent" value={s[k]} onChange={(e) => set({ [k]: e.target.value })} /><span className="eyebrow text-[0.6rem]">{l}</span></label>))}
            </div>
          </Group>
          <Group label={card === "poster" ? "Team identity" : "Logos & branding"}>
            {mode === "team" && <Upload label="Team logo" on={async (f) => upsertTeam({ ...teams[target], logo: await readFile(f) })} />}
            {mode === "driver" && <Upload label="Driver logo" on={async (f) => setDriverLogo(await readFile(f))} />}
            {card !== "poster" && <>
            <Upload label="Custom branding" on={async (f) => set({ branding: await readFile(f) })} />
            {s.branding && <button className="btn btn-sm btn-ghost" onClick={() => set({ branding: undefined })}>Remove branding</button>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.watermark} onChange={(e) => set({ watermark: e.target.checked })} /> Creator watermark</label>
            {s.watermark && <input className="field w-full" value={s.watermarkText} onChange={(e) => set({ watermarkText: e.target.value })} />}
            </>}
          </Group>
          {(card === "results" || card === "poster") && <Group label={`Races (${items.length})`}>
            <div className="flex gap-1"><button className="btn btn-sm" onClick={() => setExcluded(new Set())}>All</button><button className="btn btn-sm" onClick={() => setExcluded(new Set(season.races.map((r) => r.id)))}>None</button></div>
            <div className="grid max-h-48 grid-cols-2 gap-x-2 overflow-auto">
              {season.races.map((r) => <label key={r.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!excluded.has(r.id)} onChange={() => setExcluded((x) => { const n = new Set(x); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} /><Flag code={r.country} /> {r.name.replace(" Grand Prix", "")}</label>)}
            </div>
          </Group>}
        </aside>
        <div ref={boxRef} className="min-w-0">
          {(() => {
            const common = { s, year: season.year, drivers, teams };
            let body: React.ReactNode = null, empty = "No results to show for this selection yet. Enter race results first.";
            if (card === "poster") {
              body = <SeasonPoster ref={svgRef} s={s} year={season.year} name={title || autoTitle} teamName={posterTeam?.constructor ?? "Independent"} teamColor={posterTeam?.color ?? s.accent} logo={mode === "driver" ? driverLogo ?? posterTeam?.logo : posterTeam?.logo} photo={photo} pose={pose} teamMode={mode === "team"} rows={posterRows} position={posterPosition} points={posterPoints} />;
            } else if (card === "results") { if (items.length) body = <ResultGraphic ref={svgRef} s={s} year={season.year} title={finalTitle} subtitle={sub} items={items} logo={logo} />; }
            else if (card === "grid") {
              empty = "Run qualifying or a race first to set the starting grid.";
              if (cardRace && gridSlots.length) body = <StartingGridCard ref={svgRef} {...common} title={title || "Starting grid"} subtitle={`R${season.races.indexOf(cardRace) + 1} · ${cardRace.name} · ${cardRace.circuit}`} slots={gridSlots} cars={gridCars} />;
            } else if (card === "duel") {
              empty = "A championship duel needs at least two drivers with results.";
              if (duel && duel.rounds.length) body = <ChampionshipDuelCard ref={svgRef} {...common} title={title || "Championship duel"} subtitle={`${drivers[duel.a.driverId]?.name.split(" ").pop()} vs ${drivers[duel.b.driverId]?.name.split(" ").pop()} · after round ${duel.rounds[duel.rounds.length - 1].round}`} duel={duel} />;
            } else {
              empty = "Finish a race to build its weekend recap.";
              if (recap && cardRace) body = <WeekendRecapCard ref={svgRef} {...common} title={title || cardRace.name} subtitle={`R${recap.round} · ${cardRace.circuit}${cardRace.date ? ` · ${cardRace.date}` : ""}`} recap={recap} flag={flags[cardRace.country]} />;
            }
            if (!body) return <Empty>{empty}</Empty>;
            return (
              <div style={{ width: s.width * scale, height: s.height * scale }} className="mx-auto overflow-hidden border shadow-2xl">
                <div style={{ width: s.width, height: s.height, transform: `scale(${scale})`, transformOrigin: "top left" }}>{body}</div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="panel grid gap-2 p-3"><div className="eyebrow">{label}</div>{children}</div>;
}
function Num({ label, v, on }: { label: string; v: number; on: (n: number) => void }) {
  return <label className="flex flex-1 items-center gap-1"><span className="eyebrow">{label}</span><input className="field num w-full" type="number" min={400} max={4000} value={v} onChange={(e) => on(Math.max(400, Math.min(4000, +e.target.value || 400)))} /></label>;
}
function Range({ label, v, on }: { label: string; v: number; on: (n: number) => void }) {
  return <label className="grid gap-1"><span className="flex justify-between text-xs text-muted-foreground">{label}<span className="num">{v.toFixed(2)}</span></span><input type="range" min={0.5} max={1.6} step={0.05} value={v} onChange={(e) => on(+e.target.value)} className="accent-primary" /></label>;
}
function Upload({ label, on }: { label: string; on: (f: File) => void }) {
  return <label className="flex items-center justify-between gap-2 text-xs"><span className="text-muted-foreground">{label}</span><input aria-label={label} type="file" accept="image/*" className="w-44 text-xs" onChange={(e) => e.target.files?.[0] && on(e.target.files[0])} /></label>;
}
