import { forwardRef } from "react";
import type { GraphicSettings } from "@/lib/f1/types";

export interface GraphicItem {
  key: string;
  flag: string;
  label: string;
  tone: "gold" | "silver" | "bronze" | "dnf" | "other";
}

interface Props {
  s: GraphicSettings;
  year: number;
  title: string;
  subtitle: string;
  items: GraphicItem[];
  logo?: string;
}

/** Portrait broadcast-style result graphic rendered as pure SVG (exportable as SVG/PNG/JPG). */
export const ResultGraphic = forwardRef<SVGSVGElement, Props>(function ResultGraphic({ s, year, title, subtitle, items, logo }, ref) {
  const W = s.width, H = s.height;
  const pad = W * 0.075;
  const yearSize = W * 0.24 * s.yearScale;
  const font = `'${s.font}', 'Barlow Condensed', sans-serif`;
  const headerBottom = pad + yearSize * 0.92 + W * 0.1;
  const footer = s.watermark || s.branding ? H * 0.07 : H * 0.03;
  const cols = s.columns;
  const perCol = Math.max(1, Math.ceil(items.length / cols));
  const area = H - headerBottom - footer - pad * 0.5;
  const rowH = Math.min(area / perCol, W * 0.105 * s.rowScale);
  const colW = (W - pad * 2) / cols;
  const tone = { gold: s.gold, silver: s.silver, bronze: s.bronze, dnf: s.dnf, other: s.other };
  const yearX = s.yearAlign === "left" ? pad : W - pad;
  const anchor = s.yearAlign === "left" ? "start" : "end";
  const logoSize = W * 0.2;
  const logoX = s.logoPosition === "right" ? W - pad - logoSize : pad;
  const showLogo = logo && s.logoPosition !== "none";
  // avoid overlapping year with logo when both on same side
  const logoY = showLogo && ((s.logoPosition === "left") === (s.yearAlign === "left")) ? headerBottom - logoSize * 0.2 - W * 0.02 : pad;

  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: "block" }}>
      <rect width={W} height={H} fill={s.bg} />
      {(s.style ?? "classic") === "classic" && <>
      <polygon points={`${W * 0.45},0 ${W},0 ${W},${H * 0.42} ${W * 0.12},${H * 0.42}`} fill={s.shape} opacity={0.9} transform={`skewX(-14)`} />
      <polygon points={`0,${H * 0.62} ${W * 0.62},${H} 0,${H}`} fill={s.shape} opacity={0.75} />
      <polygon points={`${W * 0.7},${H} ${W},${H * 0.55} ${W},${H}`} fill={s.shape} opacity={0.5} />
      <polygon points={`${W * 0.58},0 ${W * 0.62},0 ${W * 0.2},${H} ${W * 0.16},${H}`} fill={s.shape} opacity={0.35} />
      </>}
      {s.style === "bars" && <rect x={0} y={0} width={W * 0.02} height={H} fill={s.accent} />}
      {s.style === "numbered" && <polygon points={`${W * 0.7},0 ${W},0 ${W},${H * 0.3}`} fill={s.shape} opacity={0.8} />}
      <rect x={s.yearAlign === "left" ? pad : W - pad - W * 0.12} y={pad * 0.7} width={W * 0.12} height={W * 0.012} fill={s.accent} />

      <text x={yearX} y={pad + yearSize * 0.85} fontFamily={font} fontWeight={900} fontSize={yearSize} fill={s.other} textAnchor={anchor} letterSpacing={-yearSize * 0.02}>{year}</text>
      <text x={yearX} y={pad + yearSize * 0.92 + W * 0.045} fontFamily={font} fontWeight={800} fontSize={W * 0.046} fill={s.accent} textAnchor={anchor} letterSpacing={W * 0.004}>{title.toUpperCase()}</text>
      <text x={yearX} y={pad + yearSize * 0.92 + W * 0.08} fontFamily={font} fontWeight={600} fontSize={W * 0.026} fill={s.silver} opacity={0.75} textAnchor={anchor} letterSpacing={W * 0.006}>{subtitle.toUpperCase()}</text>
      {showLogo && <image href={logo} x={logoX} y={logoY} width={logoSize} height={logoSize} preserveAspectRatio="xMidYMid meet" />}

      {items.map((it, i) => {
        const c = Math.floor(i / perCol), r = i % perCol;
        const x = pad + c * colW;
        const y = headerBottom + r * rowH + rowH * 0.72;
        return (
          <g key={it.key}>
            {s.style === "bars" && <rect x={x - rowH * 0.12} y={y - rowH * 0.62} width={colW - pad * 0.3} height={rowH * 0.8} fill={s.shape} opacity={0.6} />}
            {it.flag ? (
              <image href={it.flag} x={x} y={y - rowH * 0.5} width={rowH * 0.78} height={rowH * 0.52} preserveAspectRatio="xMidYMid slice" />
            ) : (
              <rect x={x} y={y - rowH * 0.5} width={rowH * 0.78} height={rowH * 0.52} fill={s.shape} />
            )}
            {s.style === "numbered" && <text x={x - rowH * 0.15} y={y} fontFamily={font} fontWeight={700} fontSize={rowH * 0.4} fill={s.silver} opacity={0.6} textAnchor="end">{i + 1}</text>}
            <text x={x + rowH * 1.05} y={y} fontFamily={font} fontWeight={900} fontSize={rowH * 0.7} fill={tone[it.tone]} letterSpacing={rowH * 0.01}>{it.label}</text>
          </g>
        );
      })}

      {s.branding && <image href={s.branding} x={pad} y={H - footer} width={W * 0.25} height={footer * 0.7} preserveAspectRatio="xMinYMid meet" />}
      {s.watermark && <text x={W - pad} y={H - footer * 0.45} fontFamily={font} fontWeight={700} fontSize={W * 0.022} fill={s.silver} opacity={0.55} textAnchor="end" letterSpacing={W * 0.006}>{s.watermarkText}</text>}
    </svg>
  );
});
