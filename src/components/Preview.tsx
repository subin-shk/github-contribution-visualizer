'use client';

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { pointInPolygon, svgDataUri } from '@/lib/client/files.ts';
import type { HitTarget } from '@/lib/render/types.ts';
import { formatLongDate } from '@/lib/util/dates.ts';

interface Props {
  svg: string;
  width: number;
  height: number;
  targets: HitTarget[];
  alt: string;
  busy: boolean;
}

const centroid = (poly: HitTarget['polygon']): [number, number] => {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys)];
};

/**
 * Shows the rendered SVG through an <img>, exactly as GitHub will (no scripts, no external
 * resources), with an accessible hover/keyboard layer for inspecting individual days.
 */
export function Preview({ svg, width, height, targets, alt, busy }: Props) {
  const url = useMemo(() => svgDataUri(svg), [svg]);
  const [active, setActive] = useState<{ target: HitTarget; x: number; y: number } | null>(null);

  // Chronological order for arrow-key navigation (targets arrive nearest-first).
  const byIndex = useMemo(() => [...targets].sort((a, b) => a.index - b.index), [targets]);
  const activeIndex = active?.target.index;
  const current = activeIndex === undefined ? undefined : byIndex.find((t) => t.index === activeIndex);
  const shown = active && current ? { ...active, target: current } : null;

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * width;
    const y = ((e.clientY - rect.top) / rect.height) * height;
    const hit = targets.find((t) => pointInPolygon(x, y, t.polygon));
    setActive(hit ? { target: hit, x, y } : null);
  }

  function focusDay(index: number) {
    const t = byIndex[Math.max(0, Math.min(byIndex.length - 1, index))];
    if (!t) return;
    const [x, y] = centroid(t.polygon);
    setActive({ target: t, x, y });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const pos = active ? byIndex.findIndex((t) => t.index === active.target.index) : -1;
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, PageDown: 30, PageUp: -30 };
    if (e.key in moves) {
      e.preventDefault();
      focusDay(pos < 0 ? byIndex.length - 1 : pos + (moves[e.key] ?? 0));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      focusDay(e.key === 'Home' ? 0 : byIndex.length - 1);
    } else if (e.key === 'Escape') {
      setActive(null);
    }
  }

  const label = shown
    ? `${formatLongDate(shown.target.date)}: ${shown.target.count} contribution${shown.target.count === 1 ? '' : 's'}`
    : '';

  return (
    <div className="preview">
      <div
        className={`preview__frame${busy ? ' is-busy' : ''}`}
        style={{ aspectRatio: `${width} / ${height}` }}
        tabIndex={0}
        role="group"
        aria-roledescription="chart"
        aria-label="Visualization preview. Left and right arrows step one day, up and down one week, Home and End jump to the first or last day."
        onPointerMove={onPointerMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URI of the generated SVG */}
        <img src={url} alt={alt} width={width} height={height} className="preview__img" draggable={false} />
        {shown ? (
          <div
            className="tooltip"
            style={{ left: `${(shown.x / width) * 100}%`, top: `${(shown.y / height) * 100}%` }}
            aria-hidden="true"
          >
            <strong>{shown.target.count}</strong> contribution{shown.target.count === 1 ? '' : 's'}
            <span>{formatLongDate(shown.target.date)}</span>
          </div>
        ) : null}
        {busy ? (
          <div className="preview__busy" role="status">
            <span className="spinner" aria-hidden="true" /> Fetching contributions…
          </div>
        ) : null}
      </div>
      <p className="sr-only" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
