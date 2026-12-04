import { useRef, useState } from "react";
import { Check, Copy, Download, Upload } from "lucide-react";
import { useStudio } from "@/lib/f1/store";
import { buildPrompt, exportPreset, parsePreset } from "@/lib/f1/aiPreset";
import { ensureRatings } from "@/lib/f1/sim";
import type { CarMode, Season } from "@/lib/f1/types";

export const CAR_MODES: [CarMode, string, string][] = [
  ["live", "Live real-world", "Car pace follows each team's real qualifying gap to pole over the last three weekends."],
  ["equal", "Equal machinery", "Every car is equally fast — a pure test of the drivers."],
  ["compressed", "Compressed field", "Gaps between cars are halved for closer racing."],
  ["stretched", "Stretched gaps", "Car advantages are bigger, like a dominant era."],
  ["custom", "Custom tuning", "Uses exactly the team ratings below (or from an AI stats file)."],
];

export function CarModePicker({ season }: { season: Season }) {
  const mode = season.carMode ?? "live";
  return (
    <div className="panel mb-4 grid gap-2 p-3 text-sm">
      <div className="eyebrow">Car performance</div>
      <div className="flex flex-wrap gap-1">{CAR_MODES.map(([m, l]) => (
        <button key={m} className={`btn btn-sm ${mode === m ? "btn-primary" : ""}`} aria-pressed={mode === m} onClick={() => useStudio.getState().updateSeason(season.id, (s) => { s.carMode = m; })}>{l}</button>))}</div>
      <p className="text-xs text-muted-foreground">{CAR_MODES.find((x) => x[0] === mode)?.[2]} With no qualifying data yet, the ratings below are used.</p>
    </div>
  );
}

export function AiStats({ season }: { season: Season }) {
  const drivers = useStudio((s) => s.drivers), teams = useStudio((s) => s.teams);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const prompt = buildPrompt(season, drivers, teams);
  const apply = (raw: string) => {
    try {
      const p = parsePreset(raw, season);
      useStudio.getState().updateSeason(season.id, (s) => {
        const R = ensureRatings(s);
        Object.assign(R.teams, p.teams); Object.assign(R.drivers, p.drivers); Object.assign(R.form, p.form);
        if (Object.keys(p.teams).length) s.carMode = "custom";
      });
      setMsg({ ok: true, t: `Applied ratings for ${p.applied} teams and drivers.${p.skipped.length ? ` Skipped unknown: ${p.skipped.join(", ")}.` : ""}${Object.keys(p.teams).length ? " Car performance switched to Custom tuning." : ""}` });
      setText("");
    } catch (e) {
      setMsg({ ok: false, t: e instanceof Error && !(e instanceof SyntaxError) ? e.message : "That isn't valid JSON. Copy ChatGPT's whole code block and try again." });
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportPreset(season), null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `stats-${season.year}.json`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="panel grid content-start gap-3 p-4 text-sm">
        <div className="eyebrow">1 · Ask the AI</div>
        <p className="text-muted-foreground">Copy this prompt into ChatGPT (or any AI). It lists this season's exact teams and drivers, and asks the AI to rate them from the real {season.year} season.</p>
        <textarea readOnly className="field num h-48 w-full text-xs" value={prompt} aria-label="AI prompt" />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={async () => { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy prompt"}</button>
          <button className="btn" onClick={download}><Download size={14} /> Download current stats</button>
        </div>
      </div>
      <div className="panel grid content-start gap-3 p-4 text-sm">
        <div className="eyebrow">2 · Paste the answer</div>
        <p className="text-muted-foreground">Paste the AI's whole reply here, or upload the .json file it gave you. Only this season's ratings change.</p>
        <textarea className="field num h-48 w-full text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "format": "f1-studio-stats", ... }' aria-label="AI reply" />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!text.trim()} onClick={() => apply(text)}><Check size={14} /> Apply stats</button>
          <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={14} /> Upload .json</button>
          <input ref={fileRef} type="file" accept=".json,application/json,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) apply(await f.text()); e.target.value = ""; }} />
        </div>
        {msg && <p className={`text-xs ${msg.ok ? "text-foreground" : "text-destructive"}`} role="status">{msg.t}</p>}
      </div>
    </div>
  );
}
