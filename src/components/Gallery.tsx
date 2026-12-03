'use client';

import { useMemo } from 'react';
import { svgDataUri } from '@/lib/client/files.ts';
import { GALLERY } from '@/lib/config/presets.ts';
import { configFromParams } from '@/lib/config/schema.ts';
import { createDemoSeries } from '@/lib/contributions/demo.ts';
import { renderWorld } from '@/lib/render/index.ts';

/**
 * Preset previews are drawn in the browser with the same renderer as everything else, so the
 * gallery also works on a static host (GitHub Pages) with no image endpoint. `ready` is false
 * during prerendering, which keeps large data URIs out of the HTML.
 */
export function Gallery({ onApply, ready }: { onApply: (params: string) => void; ready: boolean }) {
  const thumbs = useMemo(() => {
    if (!ready) return null;
    const series = createDemoSeries(new Date());
    return GALLERY.map((preset) => svgDataUri(renderWorld({ series, config: configFromParams(new URLSearchParams(preset.params)), idPrefix: `g-${preset.id}` }).svg));
  }, [ready]);

  return (
    <section id="gallery" className="gallery" aria-labelledby="gallery-title">
      <p className="eyebrow">Gallery</p>
      <h2 id="gallery-title" className="h2">
        Starting points
      </h2>
      <p className="lead-sm">Rendered in your browser from labeled demo data. Apply one to keep your own contributions and swap the look.</p>
      <ul className="gallery__grid">
        {GALLERY.map((preset, i) => (
          <li key={preset.id} className="gallery__item">
            {thumbs ? (
              // eslint-disable-next-line @next/next/no-img-element -- inline SVG data URI from our own renderer
              <img src={thumbs[i]} alt={`${preset.name} example: ${preset.blurb}`} width={960} height={360} className="gallery__img" />
            ) : (
              <span className="gallery__img" style={{ display: 'block', aspectRatio: '960 / 360' }} aria-hidden="true" />
            )}
            <div className="gallery__meta">
              <div>
                <h3 className="gallery__name">{preset.name}</h3>
                <p className="gallery__blurb">{preset.blurb}</p>
              </div>
              <button type="button" className="btn btn--sm" onClick={() => onApply(preset.params)}>
                Use this style
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
