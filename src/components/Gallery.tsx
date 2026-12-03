'use client';

import { GALLERY } from '@/lib/config/presets.ts';
import { IMAGE_ENDPOINT } from '@/lib/export/markdown.ts';

export function Gallery({ onApply }: { onApply: (params: string) => void }) {
  return (
    <section id="gallery" className="gallery" aria-labelledby="gallery-title">
      <p className="eyebrow">Gallery</p>
      <h2 id="gallery-title" className="h2">
        Starting points
      </h2>
      <p className="lead-sm">Rendered live by this server from labeled demo data. Apply one to keep your own contributions and swap the look.</p>
      <ul className="gallery__grid">
        {GALLERY.map((preset) => (
          <li key={preset.id} className="gallery__item">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG rendered by our own endpoint */}
            <img src={`${IMAGE_ENDPOINT}?demo=1&${preset.params}`} alt={`${preset.name} example: ${preset.blurb}`} loading="lazy" width={960} height={360} className="gallery__img" />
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
