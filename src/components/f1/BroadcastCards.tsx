import { forwardRef } from "react";
import type { Driver, GraphicSettings, Team } from "@/lib/f1/types";
import { TYRE_COLOR, type Duel, type DuelSide, type GridSlot, type Recap, type Tyre } from "@/lib/f1/broadcast";

/** Broadcast cards rendered as pure SVG so they export as SVG/PNG/JPG with the same pipeline as the result graphic. */

interface Common { s: GraphicSettings; year: number; title: string; subtitle: string; drivers: Record<string, Driver>; teams: Record<string, Team>; logo?: string }

const fontOf = (s: GraphicSettings) => `'${s.font}', 'Barlow Condensed', sans-serif`;
const surname = (d?: Driver) => (d?.name.split(" ").slice(-1)[0] ?? "—").toUpperCase();
const given = (d?: Driver) => d?.name.split(" ").slice(0, -1).join(" ").toUpperCase() ?? "";
/** Shrinks text that would overflow `maxChars` characters at the base size. */
const fit = (size: number, text: string, maxChars: number) => size * Math.min(1, maxChars / Math.max(1, text.length));
const colorOf = (teams: Record<string, Team>, id: string | null | undefined, fallback: string) => (id ? teams[id]?.color : undefined) ?? fallback;

/** Shared backdrop, year, title and footer so every card matches the result graphic. */
function Frame({ s, year, title, subtitle, logo, children }: Pick<Common, "s" | "year" | "title" | "subtitle" | "logo"> & { children: (g: { pad: number; top: number; bottom: number; W: number; H: number; font: string }) => React.ReactNode }) {
  const W = s.width, H = s.height, pad = W * 0.075, font = fontOf(s);
  const yearSize = W * 0.16 * s.yearScale;
  const top = pad + yearSize * 0.92 + W * 0.095;
  const footer = s.watermark || s.branding ? H * 0.07 : H * 0.03;
  const left = s.yearAlign === "left";
  const x = left ? pad : W - pad, anchor = left ? "start" : "end";
  return (
    <>
      <rect width={W} height={H} fill={s.bg} />
      {(s.style ?? "classic") === "classic" && <>
        <polygon points={`${W * 0.45},0 ${W},0 ${W},${H * 0.3} ${W * 0.12},${H * 0.3}`} fill={s.shape} opacity={0.9} transform="skewX(-14)" />
        <polygon points={`0,${H * 0.72} ${W * 0.62},${H} 0,${H}`} fill={s.shape} opacity={0.7} />
      </>}
      {s.style === "bars" && <rect x={0} y={0} width={W * 0.02} height={H} fill={s.accent} />}
      <rect x={left ? pad : W - pad - W * 0.12} y={pad * 0.7} width={W * 0.12} height={W * 0.012} fill={s.accent} />
      <text x={x} y={pad + yearSize * 0.85} fontFamily={font} fontWeight={900} fontSize={yearSize} fill={s.other} textAnchor={anchor} letterSpacing={-yearSize * 0.02}>{year}</text>
      <text x={x} y={pad + yearSize * 0.92 + W * 0.04} fontFamily={font} fontWeight={800} fontSize={fit(W * 0.046, title, 24)} fill={s.accent} textAnchor={anchor} letterSpacing={W * 0.004}>{title.toUpperCase()}</text>
      <text x={x} y={pad + yearSize * 0.92 + W * 0.073} fontFamily={font} fontWeight={600} fontSize={fit(W * 0.024, subtitle, 46)} fill={s.silver} opacity={0.75} textAnchor={anchor} letterSpacing={W * 0.005}>{subtitle.toUpperCase()}</text>
      {logo && s.logoPosition !== "none" && <image href={logo} x={s.logoPosition === "right" ? W - pad - W * 0.14 : pad} y={pad * 0.9} width={W * 0.14} height={W * 0.14} preserveAspectRatio="xMidYMid meet" opacity={left === (s.logoPosition === "left") ? 0 : 1} />}
      {children({ pad, top, bottom: H - footer - pad * 0.3, W, H, font })}
      {s.branding && <image href={s.branding} x={pad} y={H - footer} width={W * 0.25} height={footer * 0.7} preserveAspectRatio="xMinYMid meet" />}
      {s.watermark && <text x={W - pad} y={H - footer * 0.45} fontFamily={font} fontWeight={700} fontSize={W * 0.022} fill={s.silver} opacity={0.55} textAnchor="end" letterSpacing={W * 0.006}>{s.watermarkText}</text>}
    </>
  );
}

const Root = forwardRef<SVGSVGElement, { s: GraphicSettings; children: React.ReactNode }>(function Root({ s, children }, ref) {
  return <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={s.width} height={s.height} viewBox={`0 0 ${s.width} ${s.height}`} style={{ display: "block" }}>{children}</svg>;
});

/** A stylised helmet in team colours with the car number on the side. Not a licensed helmet design. */
function Helmet({ x, y, size, color, number, stripe }: { x: number; y: number; size: number; color: string; number: number | null; stripe: string }) {
  const k = size / 60;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <path d="M3 28 C3 11 16 2 31 2 C47 2 58 13 58 28 L58 38 C58 42 55 45 51 45 L13 45 C7 45 3 41 3 35 Z" fill={color} />
      <path d="M31 14 L58 14 L58 29 L25 29 C25 21 27 17 31 14 Z" fill="#0b0b10" />
      <path d="M31 14 L58 14 L58 18 L28 18 Z" fill="#fff" opacity={0.18} />
      <rect x={3} y={35} width={55} height={4} fill={stripe} opacity={0.9} />
      {number != null && <text x={17} y={31} fontFamily="monospace" fontWeight={900} fontSize={13} fill="#fff" textAnchor="middle" stroke="#0008" strokeWidth={0.6}>{number}</text>}
    </g>
  );
}

function TyreChip({ x, y, r, tyre, font }: { x: number; y: number; r: number; tyre: Tyre | null; font: string }) {
  const c = tyre ? TYRE_COLOR[tyre] : "#777";
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#0b0b10" stroke={c} strokeWidth={r * 0.28} />
      <text x={x} y={y + r * 0.36} fontFamily={font} fontWeight={900} fontSize={r * 1.05} fill={c} textAnchor="middle">{tyre ? tyre[0].toUpperCase() : "–"}</text>
    </g>
  );
}

// ---------------------------------------------------------------- starting grid

export const StartingGridCard = forwardRef<SVGSVGElement, Common & { slots: GridSlot[]; cars: number }>(function StartingGridCard({ slots, cars, ...c }, ref) {
  const { s, drivers, teams } = c;
  const shown = slots.slice(0, Math.max(2, cars));
  return (
    <Root ref={ref} s={s}>
      <Frame {...c}>
        {({ pad, top, bottom, W, font }) => {
          const rows = Math.ceil(shown.length / 2);
          const gap = W * 0.025;
          const colW = (W - pad * 2 - gap) / 2;
          const stagger = Math.min((bottom - top) * 0.06, W * 0.05);
          const rowH = (bottom - top - stagger) / Math.max(1, rows);
          const h = Math.min(rowH * 0.86, W * 0.15);
          return shown.map((g, i) => {
            const col = i % 2, row = Math.floor(i / 2);
            const x = pad + col * (colW + gap), y = top + row * rowH + (col ? stagger : 0);
            const team = g.teamId ? teams[g.teamId] : undefined, color = team?.color ?? "#888";
            const d = drivers[g.driverId];
            const tone = g.pos === 1 ? s.gold : g.pos === 2 ? s.silver : g.pos === 3 ? s.bronze : s.other;
            const name = surname(d);
            return (
              <g key={g.driverId}>
                <rect x={x} y={y} width={colW} height={h} rx={h * 0.08} fill={s.shape} opacity={0.85} />
                <rect x={x} y={y} width={h * 0.07} height={h} fill={color} />
                <text x={x + h * 0.17} y={y + h * 0.66} fontFamily={font} fontWeight={900} fontSize={g.pos > 9 ? h * 0.44 : h * 0.56} fill={tone}>{g.pos}</text>
                <Helmet x={x + h * 0.88} y={y + h * 0.16} size={h * 0.68} color={color} number={g.number} stripe={s.accent} />
                <text x={x + h * 1.68} y={y + h * 0.4} fontFamily={font} fontWeight={600} fontSize={h * 0.2} fill={s.silver} opacity={0.75}>{given(d)}</text>
                <text x={x + h * 1.68} y={y + h * 0.68} fontFamily={font} fontWeight={900} fontSize={fit(h * 0.34, name, 9)} fill={s.other}>{name}</text>
                <text x={x + h * 1.68} y={y + h * 0.88} fontFamily={font} fontWeight={600} fontSize={fit(h * 0.17, team?.constructor ?? "", 16)} fill={color} letterSpacing={h * 0.01}>{(team?.constructor ?? "").toUpperCase()}</text>
                <TyreChip x={x + colW - h * 0.42} y={y + h * 0.4} r={h * 0.2} tyre={g.tyre} font={font} />
                {g.time && <text x={x + colW - h * 0.1} y={y + h * 0.86} fontFamily={font} fontWeight={600} fontSize={h * 0.17} fill={s.silver} opacity={0.8} textAnchor="end">{g.time}</text>}
              </g>
            );
          });
        }}
      </Frame>
    </Root>
  );
});

// ---------------------------------------------------------------- championship duel

export const ChampionshipDuelCard = forwardRef<SVGSVGElement, Common & { duel: Duel }>(function ChampionshipDuelCard({ duel, ...c }, ref) {
  const { s, drivers, teams } = c;
  return (
    <Root ref={ref} s={s}>
      <Frame {...c}>
        {({ pad, top, bottom, W, font }) => {
          const { a, b } = duel;
          const ca = colorOf(teams, a.teamId, s.gold);
          let cb = colorOf(teams, b.teamId, s.silver);
          if (a.teamId === b.teamId || cb === ca) cb = s.accent;
          const mid = W / 2, panelW = (W - pad * 2) / 2 - W * 0.01;
          const headH = (bottom - top) * 0.31;
          const side = (d: DuelSide, color: string, right: boolean) => {
            const dr = drivers[d.driverId], x = right ? W - pad : pad, anchor = right ? "end" : "start", name = surname(dr);
            const px0 = x + (right ? -W * 0.03 : W * 0.03), ptsSize = W * 0.05, ptsW = String(d.points).length * ptsSize * 0.52 + W * 0.014;
            return (
              <g>
                <rect x={right ? W - pad - panelW : pad} y={top} width={panelW} height={headH} fill={s.shape} opacity={0.85} />
                <rect x={right ? W - pad - W * 0.012 : pad} y={top} width={W * 0.012} height={headH} fill={color} />
                <text x={px0} y={top + headH * 0.15} fontFamily={font} fontWeight={700} fontSize={W * 0.022} fill={s.silver} opacity={0.75} textAnchor={anchor}>P{d.position} · {(teams[d.teamId ?? ""]?.constructor ?? "").toUpperCase()}</text>
                <text x={px0} y={top + headH * 0.35} fontFamily={font} fontWeight={600} fontSize={W * 0.026} fill={s.other} opacity={0.8} textAnchor={anchor}>{given(dr)}</text>
                <text x={px0} y={top + headH * 0.64} fontFamily={font} fontWeight={900} fontSize={fit(W * 0.075, name, 8)} fill={s.other} textAnchor={anchor}>{name}</text>
                <text x={px0} y={top + headH * 0.94} fontFamily={font} fontWeight={900} fontSize={ptsSize} fill={color} textAnchor={anchor}>{d.points}</text>
                <text x={right ? px0 - ptsW : px0 + ptsW} y={top + headH * 0.94} fontFamily={font} fontWeight={700} fontSize={W * 0.022} fill={s.silver} textAnchor={anchor}>PTS</text>
              </g>
            );
          };
          const stats: [string, number, number][] = [["WINS", a.wins, b.wins], ["POLES", a.poles, b.poles], ["PODIUMS", a.podiums, b.podiums], ["FASTEST LAP", a.fastestLaps, b.fastestLaps]];
          const rowsTop = top + headH + W * 0.03, rowH = (bottom - top) * 0.075, barMax = (W - pad * 2) / 2 - W * 0.2;
          const chartTop = rowsTop + stats.length * rowH + W * 0.04, chartH = Math.max(W * 0.2, bottom - chartTop - W * 0.04);
          const n = duel.rounds.length, maxPts = Math.max(1, ...a.trajectory, ...b.trajectory);
          const px = (i: number) => pad + (n <= 1 ? (W - pad * 2) / 2 : (i / (n - 1)) * (W - pad * 2));
          const py = (v: number) => chartTop + chartH - (v / maxPts) * chartH;
          const line = (t: number[]) => t.map((v, i) => `${px(i)},${py(v)}`).join(" ");
          return (
            <>
              {side(a, ca, false)}{side(b, cb, true)}
              <text x={mid} y={top + headH * 0.55} fontFamily={font} fontWeight={900} fontSize={W * 0.05} fill={s.accent} textAnchor="middle">VS</text>
              <text x={mid} y={top + headH * 0.8} fontFamily={font} fontWeight={700} fontSize={W * 0.02} fill={s.silver} textAnchor="middle" opacity={0.8}>{duel.gap === 0 ? "LEVEL" : `${Math.abs(duel.gap)} PT GAP`}</text>
              {stats.map(([label, va, vb], i) => {
                const y = rowsTop + i * rowH, m = Math.max(1, va, vb);
                const hi = (v: number, o: number) => (v > o ? s.other : s.silver);
                return (
                  <g key={label}>
                    <rect x={mid - W * 0.1 - (va / m) * barMax} y={y + rowH * 0.28} width={(va / m) * barMax} height={rowH * 0.4} fill={ca} opacity={va >= vb ? 1 : 0.55} />
                    <rect x={mid + W * 0.1} y={y + rowH * 0.28} width={(vb / m) * barMax} height={rowH * 0.4} fill={cb} opacity={vb >= va ? 1 : 0.55} />
                    <text x={mid} y={y + rowH * 0.62} fontFamily={font} fontWeight={700} fontSize={W * 0.018} fill={s.silver} textAnchor="middle" letterSpacing={W * 0.002}>{label}</text>
                    <text x={pad} y={y + rowH * 0.7} fontFamily={font} fontWeight={900} fontSize={rowH * 0.6} fill={hi(va, vb)}>{va}</text>
                    <text x={W - pad} y={y + rowH * 0.7} fontFamily={font} fontWeight={900} fontSize={rowH * 0.6} fill={hi(vb, va)} textAnchor="end">{vb}</text>
                  </g>
                );
              })}
              <text x={pad} y={chartTop - W * 0.012} fontFamily={font} fontWeight={700} fontSize={W * 0.02} fill={s.silver} letterSpacing={W * 0.004}>POINTS TRAJECTORY</text>
              <text x={W - pad} y={chartTop - W * 0.012} fontFamily={font} fontWeight={700} fontSize={W * 0.017} fill={s.silver} opacity={0.7} textAnchor="end">{maxPts} PTS</text>
              {[0, 0.5, 1].map((f) => <line key={f} x1={pad} x2={W - pad} y1={chartTop + chartH * (1 - f)} y2={chartTop + chartH * (1 - f)} stroke={s.silver} opacity={0.18} />)}
              {n > 0 && <>
                <polyline points={line(a.trajectory)} fill="none" stroke={ca} strokeWidth={W * 0.006} strokeLinejoin="round" />
                <polyline points={line(b.trajectory)} fill="none" stroke={cb} strokeWidth={W * 0.006} strokeLinejoin="round" />
                <circle cx={px(n - 1)} cy={py(a.trajectory[n - 1])} r={W * 0.009} fill={ca} /><circle cx={px(n - 1)} cy={py(b.trajectory[n - 1])} r={W * 0.009} fill={cb} />
                <text x={pad} y={chartTop + chartH + W * 0.03} fontFamily={font} fontSize={W * 0.017} fill={s.silver} opacity={0.7}>R1</text>
                <text x={W - pad} y={chartTop + chartH + W * 0.03} fontFamily={font} fontSize={W * 0.017} fill={s.silver} opacity={0.7} textAnchor="end">R{duel.rounds[n - 1].round}</text>
              </>}
            </>
          );
        }}
      </Frame>
    </Root>
  );
});

// ---------------------------------------------------------------- weekend recap

export const WeekendRecapCard = forwardRef<SVGSVGElement, Common & { recap: Recap; flag?: string }>(function WeekendRecapCard({ recap, flag, ...c }, ref) {
  const { s, drivers, teams } = c;
  return (
    <Root ref={ref} s={s}>
      <Frame {...c}>
        {({ pad, top, bottom, W, font }) => {
          const podH = (bottom - top) * 0.58, tileH = (bottom - top) * 0.32, tilesTop = top + podH + (bottom - top) * 0.06;
          const rowH = podH / 3.3;
          const tones = [s.gold, s.silver, s.bronze];
          const tileW = (W - pad * 2 - W * 0.04) / 3;
          const tile = (i: number, label: string, id: string | undefined, teamId: string | null | undefined, big: string, small: string) => {
            const x = pad + i * (tileW + W * 0.02), color = colorOf(teams, teamId, s.accent), name = surname(drivers[id ?? ""]);
            return (
              <g key={label}>
                <rect x={x} y={tilesTop} width={tileW} height={tileH} fill={s.shape} opacity={0.85} />
                <rect x={x} y={tilesTop} width={tileW} height={W * 0.008} fill={color} />
                <text x={x + tileW * 0.07} y={tilesTop + tileH * 0.2} fontFamily={font} fontWeight={700} fontSize={W * 0.02} fill={s.accent} letterSpacing={W * 0.003}>{label}</text>
                <text x={x + tileW * 0.07} y={tilesTop + tileH * 0.5} fontFamily={font} fontWeight={900} fontSize={fit(W * 0.04, name, 8)} fill={s.other}>{id ? name : "—"}</text>
                <text x={x + tileW * 0.07} y={tilesTop + tileH * 0.78} fontFamily={font} fontWeight={900} fontSize={fit(W * 0.044, big, 9)} fill={color}>{big}</text>
                <text x={x + tileW * 0.07} y={tilesTop + tileH * 0.93} fontFamily={font} fontWeight={600} fontSize={W * 0.017} fill={s.silver} opacity={0.8}>{small}</text>
              </g>
            );
          };
          return (
            <>
              {flag && <image href={flag} x={pad} y={top - W * 0.075} width={W * 0.11} height={W * 0.073} preserveAspectRatio="xMidYMid slice" />}
              {recap.podium.map((p, i) => {
                const h = rowH * (i === 0 ? 1.25 : 0.95), gap = rowH * 0.05;
                const yy = i === 0 ? top : top + rowH * 1.25 + gap + (i - 1) * (rowH * 0.95 + gap);
                const color = colorOf(teams, p.teamId, s.accent), name = surname(drivers[p.driverId]);
                return (
                  <g key={p.driverId}>
                    <rect x={pad} y={yy} width={W - pad * 2} height={h} fill={s.shape} opacity={0.85} />
                    <rect x={pad} y={yy} width={W * 0.012} height={h} fill={color} />
                    <text x={pad + W * 0.04} y={yy + h * 0.72} fontFamily={font} fontWeight={900} fontSize={h * 0.7} fill={tones[i]}>{p.pos}</text>
                    <text x={pad + W * 0.15} y={yy + h * 0.36} fontFamily={font} fontWeight={600} fontSize={h * 0.18} fill={s.silver} opacity={0.8}>{given(drivers[p.driverId])}</text>
                    <text x={pad + W * 0.15} y={yy + h * 0.8} fontFamily={font} fontWeight={900} fontSize={fit(h * 0.42, name, 12)} fill={s.other}>{name}</text>
                    <text x={W - pad - W * 0.03} y={yy + h * 0.45} fontFamily={font} fontWeight={700} fontSize={h * 0.2} fill={color} textAnchor="end">{(teams[p.teamId ?? ""]?.constructor ?? "").toUpperCase()}</text>
                    <text x={W - pad - W * 0.03} y={yy + h * 0.8} fontFamily={font} fontWeight={800} fontSize={h * 0.28} fill={s.silver} textAnchor="end">{p.time}</text>
                  </g>
                );
              })}
              {tile(0, "POLE POSITION", recap.pole?.driverId, recap.pole?.teamId, recap.pole?.time || "—", "Qualifying lap")}
              {tile(1, "FASTEST LAP", recap.fastest?.driverId, recap.fastest?.teamId, recap.fastest?.time || "—", "Race fastest lap")}
              {tile(2, "BIGGEST MOVER", recap.mover?.driverId, recap.mover?.teamId, recap.mover ? `↑${recap.mover.gained}` : "—", recap.mover ? `P${recap.mover.from} → P${recap.mover.to}` : "No places gained")}
            </>
          );
        }}
      </Frame>
    </Root>
  );
});
