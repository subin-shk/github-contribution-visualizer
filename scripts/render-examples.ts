/**
 * Render the example gallery to examples/*.svg from clearly-labeled demo data.
 * Usage: node scripts/render-examples.ts [outDir]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { GALLERY } from '../src/lib/config/presets.ts';
import { configFromParams } from '../src/lib/config/schema.ts';
import { renderWorld } from '../src/lib/render/index.ts';

const outDir = process.argv[2] ?? 'examples';
mkdirSync(outDir, { recursive: true });
const now = new Date('2026-12-03T12:00:00Z');
const series = createDemoSeries(now);

for (const preset of GALLERY) {
  const config = configFromParams(new URLSearchParams(preset.params));
  const { svg } = renderWorld({ series, config, now, idPrefix: preset.id });
  const file = join(outDir, `${preset.id}.svg`);
  writeFileSync(file, svg);
  console.log(`${file}  ${(svg.length / 1024).toFixed(1)} KiB`);
}
