'use client';

import { useMemo } from 'react';
import { svgDataUri } from '@/lib/client/files.ts';
import type { VisualizationStyle } from '@/lib/config/schema.ts';

interface Props {
  value: VisualizationStyle;
  onChange: (style: VisualizationStyle) => void;
  /** Small live renders of the current data in each style. */
  thumbnails: Record<VisualizationStyle, string>;
}

const CARDS: Array<{ style: VisualizationStyle; title: string; text: string }> = [
  { style: 'mountains', title: 'Mountains', text: 'Layered ranges. Busy days rise into snowy peaks; quiet stretches settle into valleys.' },
  { style: 'city', title: 'City', text: 'An isometric district. Every day is a lot; more contributions build taller towers.' },
  { style: 'graph', title: 'Graph', text: 'A simple line graph of daily contributions, with a true-to-scale axis.' },
];

function Thumb({ svg }: { svg: string }) {
  const url = useMemo(() => (svg ? svgDataUri(svg) : null), [svg]);
  // eslint-disable-next-line @next/next/no-img-element -- data: URI of a generated SVG
  return url ? <img src={url} alt="" className="style-card__thumb" /> : <span className="style-card__thumb" />;
}

export function StyleSelector({ value, onChange, thumbnails }: Props) {
  return (
    <div className="style-selector" role="radiogroup" aria-label="Visualization style">
      {CARDS.map((card) => (
        <label key={card.style} className={`style-card${value === card.style ? ' is-selected' : ''}`}>
          <input type="radio" name="visualization" value={card.style} checked={value === card.style} onChange={() => onChange(card.style)} className="sr-only" />
          <Thumb svg={thumbnails[card.style]} />
          <span className="style-card__text">
            <span className="style-card__title">{card.title}</span>
            <span className="style-card__desc">{card.text}</span>
          </span>
          <span className="style-card__check" aria-hidden="true" />
        </label>
      ))}
    </div>
  );
}
