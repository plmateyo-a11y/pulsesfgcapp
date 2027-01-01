import { forwardRef, useId } from "react";
import type { GraphicSettings } from "@/lib/f1/types";
import type { GraphicItem } from "./ResultGraphic";
import { ordinal } from "@/lib/f1/format";

export type SilhouettePose = "arms-wide" | "fist-raised" | "hands-on-hips";
export interface PosterRow extends GraphicItem { sprint?: { label: string; tone: GraphicItem["tone"] } }
interface Props {
  s: GraphicSettings;
  year: number;
  name: string;
  teamName: string;
  teamColor: string;
  logo?: string;
  photo?: string;
  pose: SilhouettePose;
  teamMode: boolean;
  rows: PosterRow[];
  position: number;
  points: number;
}

/** Original pre-drawn racing-suit silhouettes. No remote images or generated likenesses. */
function DriverSilhouette({ pose }: { pose: SilhouettePose }) {
  return <g fill="#030508" data-pose={pose}>
    <path d="M212 113 C204 91 204 63 216 45 C228 25 259 20 280 34 C301 49 307 80 296 105 L283 124 L283 139 L225 139 L224 123Z" />
    <path d="M225 132 L282 132 C299 141 310 158 312 193 L305 287 L293 335 L298 387 L312 554 L287 567 L263 559 L248 395 L244 337 L236 402 L220 559 L194 569 L172 557 L194 383 L199 333 L183 284 L184 190 C186 157 200 141 225 132Z" />
    <path d="M173 552 L217 552 L220 580 L190 587 L153 583 Q148 568 173 552 M267 552 L309 550 L338 572 Q344 584 330 587 L283 586 L266 578Z" />
    {pose === "arms-wide" && <>
      <path d="M205 145 Q181 134 160 149 L126 158 L72 144 L30 127 L18 149 L66 179 L124 194 Q163 194 190 182Z" />
      <path d="M284 144 Q311 132 331 145 L367 153 L413 134 L453 102 L469 121 L428 165 L374 190 Q341 192 309 183Z" />
      <path d="M30 131 L17 112 L12 88 Q7 80 3 89 L4 116 L-9 104 Q-16 104 -12 115 L3 142 L18 150Z M451 108 L456 82 L468 59 Q477 57 474 69 L467 87 L482 79 Q490 82 480 92 L470 119Z" />
    </>}
    {pose === "fist-raised" && <>
      <path d="M207 144 Q180 131 167 159 L151 224 L145 292 L169 297 L191 231 L205 182Z M144 287 L139 311 L150 329 L167 323 L176 299Z" />
      <path d="M281 143 Q306 139 322 121 L339 77 L329 25 L354 17 L368 78 Q370 89 360 110 L326 171 L307 184Z M328 28 L322 13 L326 -3 L350 -7 L360 8 L354 25Z" />
    </>}
    {pose === "hands-on-hips" && <>
      <path d="M204 145 Q180 131 163 157 L124 224 Q122 235 132 245 L180 282 L196 264 L161 227 L192 188Z M181 260 L206 263 L213 276 L199 289 L178 282Z" />
      <path d="M287 145 Q309 132 327 158 L365 223 Q370 236 358 248 L310 282 L294 264 L329 227 L302 188Z M308 261 L284 264 L278 278 L291 289 L313 281Z" />
    </>}
  </g>;
}

/** Reference-inspired season poster, kept entirely SVG for the existing export pipeline. */
export const SeasonPoster = forwardRef<SVGSVGElement, Props>(function SeasonPoster({ s, year, name, teamName, teamColor, logo, photo, pose, teamMode, rows, position, points }, ref) {
  const id = useId().replace(/:/g, "");
  const W = s.width, H = s.height;
  const font = `'${s.font}', 'Barlow Condensed', sans-serif`;
  const tones = { gold: s.gold, silver: s.silver, bronze: s.bronze, dnf: s.dnf, other: s.other };
  const parts = name.trim().split(/\s+/);
  const first = teamMode ? teamName : parts[0];
  const last = teamMode ? name : parts.slice(1).join(" ") || name;
  const header = H * 0.19;
  const perCol = Math.max(1, Math.ceil(rows.length / 2));
  const rowH = Math.min((H * 0.78) / perCol, W * 0.085 * s.rowScale);
  const colW = W * 0.245;
  const fit = (text: string, size: number, width: number) => Math.min(size, width / Math.max(1, text.length * 0.64));
  const secondary = /renault/i.test(teamName) ? "#1475c9" : /mclaren/i.test(teamName) ? "#141a24" : /red ?bull/i.test(teamName) ? "#14234b" : /ferrari/i.test(teamName) ? "#650910" : /mercedes/i.test(teamName) ? "#193237" : "#071015";
  const rankTone = position === 1 ? s.gold : position === 2 ? s.silver : position === 3 ? s.bronze : s.other;
  return <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} ${year} season poster`} style={{ display: "block" }}>
    <defs>
      <linearGradient id={`${id}-team`} x1="0" y1="1" x2="1" y2="0"><stop stopColor={secondary} /><stop offset="0.55" stopColor={teamColor} /><stop offset="1" stopColor="#e6edef" /></linearGradient>
      <linearGradient id={`${id}-shade`}><stop stopColor="#08090d" /><stop offset="0.43" stopColor="#08090d" stopOpacity="0.94" /><stop offset="0.62" stopColor="#08090d" stopOpacity="0.12" /><stop offset="1" stopColor="#08090d" stopOpacity="0" /></linearGradient>
      <clipPath id={`${id}-art`}><rect x={W * 0.48} width={W * 0.52} height={H} /></clipPath>
    </defs>
    <rect width={W} height={H} fill={`url(#${id}-team)`} />
    <g clipPath={`url(#${id}-art)`}>
      <path d={`M${W * 0.37} ${H} L${W * 0.93} 0 H${W * 1.12} L${W * 0.56} ${H}Z`} fill={secondary} opacity="0.45" />
      <path d={`M${W * 0.48} ${H} L${W} ${H * 0.09} V${H * 0.39} L${W * 0.64} ${H}Z`} fill="#020609" opacity="0.25" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${W * (0.48 + i * 0.075)} ${H} L${W * (0.8 + i * 0.075)} 0`} stroke="#fff" strokeWidth={W * 0.002} opacity="0.14" />)}
      {photo ? <image href={photo} x={W * 0.46} y={0} width={W * 0.54} height={H} preserveAspectRatio="xMidYMid slice" /> : teamMode ? <>
        <text x={W * 0.75} y={H * 0.32} textAnchor="middle" fontFamily={font} fontSize={fit(teamName.toUpperCase(), W * 0.09, W * 0.36)} fill="#fff" opacity="0.7">{teamName.toUpperCase()}</text>
        {logo ? <image href={logo} x={W * 0.56} y={H * 0.37} width={W * 0.37} height={H * 0.32} preserveAspectRatio="xMidYMid meet" /> : <text x={W * 0.76} y={H * 0.65} textAnchor="middle" fontFamily={font} fontWeight={900} fontSize={W * 0.24} fill="#fff" opacity="0.85">{teamName.split(/\s+/).map((x) => x[0]).join("").slice(0, 3)}</text>}
        <path d={`M${W * 0.54} ${H * 0.77} H${W * 0.94}`} stroke={teamColor} strokeWidth={H * 0.018} />
      </> : <g transform={`translate(${W * 0.48} ${H * 0.23}) scale(${W * 0.00108} ${H * 0.00114})`}><DriverSilhouette pose={pose} /></g>}
    </g>
    <rect width={W} height={H} fill={`url(#${id}-shade)`} />
    <text x={W * 0.018} y={H * 0.085} fill={s.other} fontFamily={font} fontWeight={900} fontSize={Math.min(W * 0.21 * s.yearScale, H * 0.11)} letterSpacing={-W * 0.008}>{year}</text>
    <path d={`M${W * 0.345} ${H * 0.012} V${H * 0.097}`} stroke={s.other} strokeWidth={W * 0.007} strokeLinecap="round" />
    {logo ? <image href={logo} x={W * 0.37} y={H * 0.014} width={W * 0.12} height={H * 0.08} preserveAspectRatio="xMidYMid meet" /> : <text x={W * 0.425} y={H * 0.066} textAnchor="middle" fill={s.other} fontFamily={font} fontSize={W * 0.036}>{teamName.split(/\s+/).map((x) => x[0]).join("").slice(0, 3)}</text>}
    <text x={W * 0.255} y={H * 0.132} textAnchor="middle" fill={s.other} fontFamily="'Dancing Script', 'Brush Script MT', cursive" fontStyle="italic" fontSize={fit(first, W * 0.061, W * 0.46)}>{first}</text>
    <text x={W * 0.255} y={H * 0.172} textAnchor="middle" fill={s.other} fontFamily={font} fontWeight={900} fontSize={fit(last.toUpperCase(), W * 0.052, W * 0.47)}>{last.toUpperCase()}</text>
    {rows.map((row, i) => {
      const x = W * 0.015 + Math.floor(i / perCol) * colW;
      const y = header + (i % perCol) * rowH;
            const flagW = Math.min(rowH * 0.97, colW * 0.36), flagH = flagW * 0.6;
      const flagY = y + (rowH - flagH) / 2;
      const imgH = flagW * 0.75;
      const clipId = `${id}-flag-${i}`;
      const tx = x + flagW + W * 0.009;
      const size = fit(row.label, Math.min(rowH * 0.55, W * 0.045), colW - flagW - W * 0.018);
      return <g key={row.key}>
        <clipPath id={clipId}><rect x={x} y={flagY} width={flagW} height={flagH} rx={flagH * 0.16} /></clipPath>
        {row.flag
          ? <image href={row.flag} x={x} y={flagY - (imgH - flagH) / 2} width={flagW} height={imgH} clipPath={`url(#${clipId})`} preserveAspectRatio="xMidYMid slice" />
          : <rect x={x} y={flagY} width={flagW} height={flagH} rx={flagH * 0.16} fill="#20242a" />}
        {row.sprint && <text x={tx} y={y + rowH * 0.25} fontFamily={font} fontWeight={700} fontSize={fit(`SPRINT: ${row.sprint.label}`, rowH * 0.205, colW - flagW - W * 0.018)} fill={s.other}>SPRINT: <tspan fill={tones[row.sprint.tone]}>{row.sprint.label}</tspan></text>}
        <text x={tx} y={y + rowH * (row.sprint ? 0.71 : 0.63)} fontFamily={font} fontWeight={900} fontSize={size} fill={tones[row.tone]}>{row.label}</text>
      </g>;
    })}
    {!rows.length && <text x={W * 0.035} y={H * 0.28} fontFamily={font} fontSize={W * 0.025} fill={s.silver}>No completed results yet</text>}
    <rect x={W * 0.625} y={H * 0.863} width={W * 0.353} height={H * 0.121} rx={W * 0.035} fill="#090b12" fillOpacity="0.92" stroke="#fff" strokeWidth={W * 0.003} />
    <text x={W * 0.8} y={H * 0.918} textAnchor="middle" fontFamily={font} fontWeight={900} fontSize={W * 0.043} fill={s.other}>{teamMode ? "WCC" : "WDC"}: <tspan fill={rankTone}>{position ? ordinal(position) : "—"}</tspan></text>
    <text x={W * 0.8} y={H * 0.965} textAnchor="middle" fontFamily={font} fontWeight={900} fontSize={fit(`Pts: ${points}`, W * 0.043, W * 0.3)} fill={s.other}>Pts: {points}</text>
  </svg>;
});
