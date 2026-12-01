import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { applyPalette, applyTheme, PALETTES, readPalette, readTheme, THEMES, type PaletteId, type ThemeId } from "@/lib/theme";

export const Route = createFileRoute("/appearance")({
  head: () => ({ meta: [{ title: "Appearance — F1 Season Studio" }, { name: "description", content: "Choose a visual theme for F1 Season Studio." }, { property: "og:title", content: "Appearance — F1 Season Studio" }, { property: "og:description", content: "Choose a visual theme for F1 Season Studio." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AppearancePage,
});

function AppearancePage() {
  const [current, setCurrent] = useState<ThemeId>("modern");
  const [palette, setPalette] = useState<PaletteId>("default");
  useEffect(() => { setCurrent(readTheme()); setPalette(readPalette()); }, []);
  const pickPalette = (id: PaletteId) => { applyPalette(id); setPalette(id); };
  const pick = (id: ThemeId) => { applyTheme(id); setCurrent(id); };
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8 fade-in">
      <Link to="/" className="btn btn-ghost btn-sm mb-4"><ArrowLeft size={14} /> Seasons</Link>
      <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Appearance</h1>
      <p className="mb-6 text-sm text-muted-foreground">Pick a theme — it applies instantly across the whole studio and is remembered.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {THEMES.map((t) => {
          const [bg, a, b] = t.colors;
          const on = current === t.id;
          return (
            <button key={t.id} onClick={() => pick(t.id)} aria-pressed={on} className={`panel theme-card p-3 text-left ${on ? "theme-card-on" : ""}`}>
              <div className={`theme-preview tp-${t.id}`} style={{ background: bg }}>
                <div className="tp-side" />
                <div className="tp-main">
                  <div className="tp-bar" style={{ background: a }} />
                  <div className="tp-row" /><div className="tp-row" /><div className="tp-row short" />
                  <div className="tp-btn" style={{ background: a }} />
                </div>
                <span className="tp-orb" style={{ background: b }} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-display text-lg font-bold uppercase">{t.name}</div>
                  <div className="text-xs text-muted-foreground">{t.blurb}</div>
                </div>
                <div className="flex items-center gap-1">
                  {t.colors.map((c) => <span key={c} className="h-4 w-4 rounded-full border" style={{ background: c }} />)}
                  {on && <span className="ml-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check size={14} /></span>}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <h2 className="mt-8 font-display text-xl font-bold uppercase tracking-wide">Colour palette</h2>
      <p className="mb-3 text-sm text-muted-foreground">Changes the accent colours of buttons, highlights and charts in any theme.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PALETTES.map((p) => (
          <button key={p.id} onClick={() => pickPalette(p.id)} aria-pressed={palette === p.id} className={`panel theme-card flex items-center gap-2 p-3 text-left text-sm font-semibold ${palette === p.id ? "theme-card-on" : ""}`}>
            <span className="flex shrink-0">{p.id === "default" ? <span className="h-5 w-5 rounded-full border" style={{ background: "conic-gradient(#e10600, #1aa3e8, #13a35b, #ff9800, #e10600)" }} /> : p.colors.map((c) => <span key={c} className="-mr-1 h-5 w-5 rounded-full border" style={{ background: c }} />)}</span>
            <span className="ml-1 min-w-0 truncate">{p.name}</span>
            {palette === p.id && <Check size={14} className="ml-auto shrink-0 text-primary" />}
          </button>
        ))}
      </div>
    </div>
  );
}
