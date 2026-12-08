import React, { useEffect, useRef, useState } from "react";

function niceTicks(max) {
  if (max <= 5) return { top: 5, ticks: [0, 1, 2, 3, 4, 5] };
  for (let mag = 1; mag <= 1e7; mag *= 10) {
    for (const m of [1, 2, 2.5, 5]) {
      const step = m * mag;
      const top = Math.ceil(max / step) * step;
      if (top / step <= 5) {
        return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
      }
    }
  }
  return { top: max, ticks: [0, max] };
}

function topRounded(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * Grouped bar chart drawn in plain SVG.
 * data: [{ label, [seriesKey]: number }]   series: [{ key, label, color }]
 */
export default function BarChart({ data, series, height = 280, ariaLabel, emptyText = "No data for this period yet." }) {
  const wrapRef = useRef(null);
  const [w, setW] = useState(0);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setW(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = Math.max(0, ...data.flatMap((d) => series.map((s) => d[s.key] || 0)));
  const { top, ticks } = niceTicks(max);
  const m = { l: 36, r: 6, t: 14, b: 32 };
  const iw = Math.max(0, w - m.l - m.r);
  const ih = height - m.t - m.b;
  const groupW = data.length ? iw / data.length : 0;
  const barGap = 4;
  const barW = Math.max(6, Math.min(28, (groupW - 16 - barGap * (series.length - 1)) / series.length));
  const yOf = (v) => m.t + ih - (v / top) * ih;

  const tip = hover != null ? data[hover] : null;
  const tipLeft = hover != null ? Math.min(Math.max(m.l + groupW * (hover + 0.5), 80), Math.max(80, w - 80)) : 0;
  const tipTop = tip ? Math.min(...series.map((s) => yOf(tip[s.key] || 0))) - 10 : 0;

  return (
    <div className={`chart ${hover != null ? "dim" : ""}`}>
      <div ref={wrapRef} style={{ position: "relative" }}>
        {w > 0 && (
          <svg width={w} height={height} role="group" aria-label={ariaLabel}>
            {ticks.map((t) => (
              <g key={t}>
                <line className="gridline" x1={m.l} x2={w - m.r} y1={yOf(t)} y2={yOf(t)} />
                <text x={m.l - 10} y={yOf(t) + 4} textAnchor="end">
                  {t}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const gx = m.l + groupW * i + (groupW - (barW * series.length + barGap * (series.length - 1))) / 2;
              const summary = `${d.label}: ${series.map((s) => `${s.label} ${d[s.key] || 0}`).join(", ")}`;
              return (
                <g
                  key={d.label}
                  tabIndex={0}
                  role="img"
                  aria-label={summary}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  style={{ outline: "none" }}
                >
                  <rect x={m.l + groupW * i} y={m.t} width={groupW} height={ih} fill="transparent" />
                  {series.map((s, si) => {
                    const v = d[s.key] || 0;
                    const h = (v / top) * ih;
                    return h > 0 ? (
                      <path
                        key={s.key}
                        className={`bar ${hover === i ? "on" : ""}`}
                        d={topRounded(gx + si * (barW + barGap), yOf(v), barW, h, 5)}
                        fill={s.color}
                      />
                    ) : null;
                  })}
                  <text x={m.l + groupW * (i + 0.5)} y={height - 9} textAnchor="middle">
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
        {max === 0 && w > 0 && <div className="chart-empty" style={{ inset: `${m.t}px 0 ${m.b}px ${m.l}px` }}>{emptyText}</div>}
        {tip && (
          <div className="chart-tip" style={{ left: tipLeft, top: tipTop }}>
            <b>{tip.label}</b>
            {series.map((s) => (
              <div key={s.key}>
                <i style={{ background: s.color }} /> {s.label}: {tip[s.key] || 0}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
