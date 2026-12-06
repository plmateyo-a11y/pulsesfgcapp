<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Architecture
- Race Lab experiments simulate cloned seasons, keep attempts in screen state, and save selected results only to a new season copy so original results and ratings cannot change.
- All app data lives client-side in a persisted zustand store (`src/lib/f1/store.ts`, localStorage) — no backend; JSON import/export is the backup path.
- Derived stats (standings, statistics, histories) are always computed from raw races/results via `src/lib/f1/compute.ts`, never stored — keeps everything in sync after edits.
- A result's team is never stored; it is derived from season entries + transfers by round (`teamOf`) so transfers rewrite future results only.
- Round number = race index + 1; reordering the calendar renumbers automatically.
- Result graphics are pure SVG (`ResultGraphic.tsx`); export inlines fonts/flags as data URLs and rasterizes via canvas.
- tsconfig strict index/optional flags are disabled for ergonomic record access.
- Season templates live as data in `src/lib/f1/library/` (one `SeasonTemplate` per year, registered in `LIBRARY`); building one always produces a fresh season copy and reuses existing drivers/teams by name/id so careers link — templates themselves are never mutated.
- Simulation ratings, form and upgrades are season-scoped fields on `Season` (`src/lib/f1/sim.ts`), so alternate-history edits never leak across seasons.
- New historical templates use season-specific team IDs so shared team records cannot overwrite historical entrants or engines.
- Championship momentum is computed from round-limited raw results, keeping highlights and comparisons aligned with replay.
- Optional dropped-score rules apply to driver championship totals only; constructor totals retain all race scores.
- Race highlights are derived by the pure highlights module from classification and grid positions; no highlight data is persisted.
- Cross-season comparisons derive metrics from raw seasons, matching drivers by shared ID and constructors by normalized name to support historical team IDs.
- Visual themes are CSS-variable overrides keyed by html[data-theme] in styles.css; choice persisted in localStorage via src/lib/theme.ts so components stay theme-agnostic.
- Driver career mode logic is pure in src/lib/f1/driverMode.ts; each career season is a new season copy, weekend decision boosts are temporary, training is permanent.
