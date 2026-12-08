"use client";

import { useState } from "react";

// Small hand-rolled SVG charts. Specs: 2px lines, ≥8px markers with 2px surface ring,
// columns ≤24px with 4px rounded data-end and square baseline, hairline solid grid,
// text in ink tokens (never series color), crosshair/tooltip on hover.

const W = 560;
const PAD = { l: 40, r: 16, t: 14, b: 26 };

function niceMax(v: number, step: number) {
  return Math.max(step, Math.ceil(v / step) * step);
}

interface Pt {
  label: string;
  value: number;
  sub?: string;
  partial?: boolean;
}

export function LineChart({
  data,
  height = 200,
  fmt,
  step,
  target,
  marker,
  ariaLabel,
}: {
  data: Pt[];
  height?: number;
  fmt: (v: number) => string;
  step: number;
  target?: { value: number; label: string };
  marker?: { index: number; label: string };
  ariaLabel: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = data.map((d) => d.value).filter((v) => !isNaN(v));
  const max = niceMax(Math.max(...vals, target?.value ?? 0), step);
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const pts = data.map((d, i) => ({ ...d, i })).filter((d) => !isNaN(d.value));
  const solid = pts.filter((d) => !d.partial);
  const path = solid.map((d, k) => `${k ? "L" : "M"}${x(d.i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const partial = pts.filter((d) => d.partial);
  const last = solid[solid.length - 1];
  const hp = hover !== null ? data[hover] : null;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 3.5} textAnchor="end" className="fill-ink-3 text-[10px] tnum">
              {fmt(t)}
            </text>
          </g>
        ))}
        {marker && (
          <g>
            <line x1={(x(marker.index) + x(marker.index - 1)) / 2} x2={(x(marker.index) + x(marker.index - 1)) / 2} y1={PAD.t - 4} y2={PAD.t + ih} stroke="var(--ink-3)" strokeWidth={1} />
            <text x={(x(marker.index) + x(marker.index - 1)) / 2 + 5} y={PAD.t + 6} className="fill-ink-2 text-[10px] font-medium">
              {marker.label}
            </text>
          </g>
        )}
        {target && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(target.value)} y2={y(target.value)} stroke="var(--good)" strokeWidth={1} strokeOpacity={0.7} />
            <text x={PAD.l + 4} y={y(target.value) - 4} className="fill-good text-[10px]">
              {target.label}
            </text>
          </g>
        )}
        <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {last && partial.length > 0 && (
          <path d={`M${x(last.i)},${y(last.value)}L${x(partial[0].i)},${y(partial[0].value)}`} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" />
        )}
        {last && (
          <>
            <circle cx={x(last.i)} cy={y(last.value)} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
            <text x={x(last.i) - 8} y={y(last.value) - 10} textAnchor="end" className="fill-ink text-[11px] font-semibold tnum">
              {fmt(last.value)}
            </text>
          </>
        )}
        {data.map((d, i) =>
          i % 2 === (data.length - 1) % 2 ? (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-ink-3 text-[10px]">
              {d.label}
            </text>
          ) : null,
        )}
        {hover !== null && !isNaN(data[hover].value) && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--ink-3)" strokeWidth={1} />
            <circle cx={x(hover)} cy={y(data[hover].value)} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
          </g>
        )}
        {data.map((_, i) => (
          <rect key={i} x={x(i) - iw / data.length / 2} y={PAD.t} width={iw / data.length} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hp && !isNaN(hp.value) && (
        <Tip left={`${(x(hover!) / W) * 100}%`}>
          <div className="font-medium">Week of {hp.label}</div>
          <div className="tnum">{fmt(hp.value)}</div>
          {hp.sub && <div className="text-white/70">{hp.sub}</div>}
        </Tip>
      )}
    </div>
  );
}

export function ColumnChart({ data, height = 200, step, fmt, marker, ariaLabel }: { data: Pt[]; height?: number; step: number; fmt: (v: number) => string; marker?: { index: number; label: string }; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value)), step);
  const iw = W - PAD.l - PAD.r;
  const ih = height - PAD.t - PAD.b;
  const band = iw / data.length;
  const bw = Math.min(24, band * 0.6);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const hp = hover !== null ? data[hover] : null;
  const bar = (i: number, v: number) => {
    const x0 = PAD.l + band * i + (band - bw) / 2;
    const top = y(v);
    const base = PAD.t + ih;
    const r = Math.min(4, (base - top) / 2);
    return `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z`;
  };
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--axis)" : "var(--grid)"} strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 3.5} textAnchor="end" className="fill-ink-3 text-[10px] tnum">
              {fmt(t)}
            </text>
          </g>
        ))}
        {marker && (
          <g>
            <line x1={PAD.l + band * marker.index} x2={PAD.l + band * marker.index} y1={PAD.t - 4} y2={PAD.t + ih} stroke="var(--ink-3)" strokeWidth={1} />
            <text x={PAD.l + band * marker.index + 5} y={PAD.t + 6} className="fill-ink-2 text-[10px] font-medium">
              {marker.label}
            </text>
          </g>
        )}
        {data.map((d, i) =>
          d.value > 0 ? <path key={i} d={bar(i, d.value)} fill="var(--series-1)" fillOpacity={d.partial ? 0.35 : hover === null || hover === i ? 1 : 0.55} /> : null,
        )}
        {data.map((d, i) =>
          i % 2 === (data.length - 1) % 2 ? (
            <text key={i} x={PAD.l + band * i + band / 2} y={height - 8} textAnchor="middle" className="fill-ink-3 text-[10px]">
              {d.label}
            </text>
          ) : null,
        )}
        {data.map((_, i) => (
          <rect key={i} x={PAD.l + band * i} y={PAD.t} width={band} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hp && (
        <Tip left={`${((PAD.l + band * hover! + band / 2) / W) * 100}%`}>
          <div className="font-medium">Week of {hp.label}</div>
          <div className="tnum">{fmt(hp.value)}</div>
          {hp.sub && <div className="text-white/70">{hp.sub}</div>}
        </Tip>
      )}
    </div>
  );
}

function Tip({ left, children }: { left: string; children: React.ReactNode }) {
  return (
    <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md bg-ink px-2.5 py-1.5 text-[11px] leading-snug whitespace-nowrap text-white shadow-lg" style={{ left }}>
      {children}
    </div>
  );
}

export function HBars({ rows, fmt }: { rows: { key: string; label: React.ReactNode; value: number; sub?: string }[]; fmt?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.key} className="group grid grid-cols-[minmax(0,1fr)_minmax(80px,38%)_36px] items-center gap-3 text-[12px]" title={r.sub}>
          <div className="truncate text-ink-2">{r.label}</div>
          <div className="h-3 rounded-r-[4px] bg-transparent">
            <div className="h-3 rounded-r-[4px] bg-[var(--series-1)] group-hover:opacity-80" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <div className="text-right font-medium tnum text-ink">{fmt ? fmt(r.value) : r.value}</div>
        </div>
      ))}
    </div>
  );
}
