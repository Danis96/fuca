import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { format } from 'date-fns';
import type { FormPoint } from '../../../lib/rivalry';

const ease = [0.22, 1, 0.36, 1] as const;
const H = 160;
const PAD_X = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 26;
const MIN = 3;
const MAX = 10;

const dotColor = { W: 'var(--brand)', D: '#636366', L: 'var(--accent-rose)' } as const;

function smoothPath(pts: Array<{ x: number; y: number }>) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const t = 0.16;
    d += ` C ${p1.x + (p2.x - p0.x) * t} ${p1.y + (p2.y - p0.y) * t}, ${p2.x - (p3.x - p1.x) * t} ${p2.y - (p3.y - p1.y) * t}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function FormChart({ series }: { series: FormPoint[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const gid = useId().replace(/:/g, '');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const avg = series.length ? series.reduce((s, p) => s + p.rating, 0) / series.length : 0;
  const recent = series.slice(-5);
  const previous = series.slice(-10, -5);
  const mean = (list: FormPoint[]) => list.reduce((s, p) => s + p.rating, 0) / list.length;
  const delta = previous.length && recent.length ? Math.round((mean(recent) - mean(previous)) * 10) / 10 : null;

  const yFor = (v: number) => PAD_TOP + (1 - (v - MIN) / (MAX - MIN)) * (H - PAD_TOP - PAD_BOTTOM);

  const pts = useMemo(() => {
    if (!width || !series.length) return [];
    const step = series.length > 1 ? (width - PAD_X * 2) / (series.length - 1) : 0;
    return series.map((p, i) => ({ x: series.length > 1 ? PAD_X + i * step : width / 2, y: yFor(p.rating) }));
  }, [width, series]);

  if (!series.length) {
    return <p className="text-sm text-[#a1a1a6] mt-3">No matches played yet</p>;
  }

  const line = smoothPath(pts);
  const area = pts.length > 1 ? `${line} L ${pts[pts.length - 1].x} ${H - PAD_BOTTOM} L ${pts[0].x} ${H - PAD_BOTTOM} Z` : '';
  const shown = active ?? series.length - 1;
  const point = series[shown];

  return (
    <div>
      <div className="flex items-end justify-between gap-4 mt-3">
        <div>
          <p className="tabular text-6xl font-extrabold tracking-[-0.04em] leading-none">{avg.toFixed(1)}</p>
          <p className="text-[15px] text-[#a1a1a6] mt-2">
            avg rating · last {series.length}
            {delta !== null && (
              <>
                {' · '}
                <span className={delta > 0 ? 'text-[var(--brand)]' : delta < 0 ? 'text-[var(--accent-rose)]' : ''}>
                  {delta > 0 ? '+' : ''}
                  {delta.toFixed(1)}
                </span>{' '}
                vs previous 5
              </>
            )}
          </p>
        </div>
        <div className="tabular text-right shrink-0">
          <p className="text-[13px] text-[#a1a1a6]">{format(point.match.date, 'EEE, MMM d')}</p>
          <p className="text-[15px] font-semibold mt-0.5">
            <span className={`form-dot ${point.result} !w-2 !h-2 inline-block mr-1.5 align-middle`} />
            {point.teamScore}–{point.oppScore} · {point.rating.toFixed(1)}
          </p>
          <p className="text-[13px] text-[#a1a1a6]">
            {[point.goals && `${point.goals}G`, point.assists && `${point.assists}A`, point.saves && `${point.saves} saves`, point.mvp && 'MVP']
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
        </div>
      </div>

      <div ref={ref} className="relative mt-6 select-none" style={{ height: H }} onMouseLeave={() => setActive(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={`Match ratings: ${series.map((p) => p.rating).join(', ')}`}>
            <defs>
              <linearGradient id={`fill-${gid}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.14" />
                <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {[6, 8].map((v) => (
              <line key={v} x1={0} x2={width} y1={yFor(v)} y2={yFor(v)} stroke="rgba(255,255,255,0.06)" />
            ))}
            <line x1={0} x2={width} y1={H - PAD_BOTTOM} y2={H - PAD_BOTTOM} stroke="rgba(255,255,255,0.1)" />

            {area && (
              <motion.path d={area} fill={`url(#fill-${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.4 }} />
            )}
            {line && (
              <motion.path
                d={line}
                fill="none"
                stroke="var(--brand)"
                strokeWidth={2}
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease }}
              />
            )}

            {pts[shown] && (
              <line x1={pts[shown].x} x2={pts[shown].x} y1={PAD_TOP} y2={H - PAD_BOTTOM} stroke="rgba(255,255,255,0.12)" />
            )}

            {pts.map((pt, i) => {
              const p = series[i];
              const isActive = i === shown;
              return (
                <g key={p.match.id}>
                  <motion.circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 5.5 : 3.5}
                    fill={dotColor[p.result]}
                    stroke="var(--surface)"
                    strokeWidth={2}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.2 + (i / series.length) * 0.7 }}
                  />
                  <text
                    x={pt.x}
                    y={H - 6}
                    textAnchor={i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}
                    fontSize="11"
                    fill={isActive ? '#f5f5f7' : '#636366'}
                    className="tabular"
                  >
                    {format(p.match.date, 'd.M')}
                  </text>
                  <rect
                    x={pt.x - width / series.length / 2}
                    y={0}
                    width={width / series.length}
                    height={H}
                    fill="transparent"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => setActive(i)}
                    style={{ cursor: 'pointer' }}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
