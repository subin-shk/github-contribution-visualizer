/**
 * Render a GitHub Contribution Visualizer SVG from the command line. Used by the GitHub Action, and handy locally.
 * Runs on plain Node >= 22.18 (built-in TypeScript type stripping), with no npm install needed.
 *
 *   GITHUB_TOKEN=... node scripts/generate.ts --user octocat --options "style=city&theme=night" --out world.svg
 *   node scripts/generate.ts --demo --options "style=mountains" --out demo.svg
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { configFromParams, configToParams } from '../src/lib/config/schema.ts';
import { createDemoSeries } from '../src/lib/contributions/demo.ts';
import { ContributionError } from '../src/lib/contributions/errors.ts';
import { fetchGitHubContributions } from '../src/lib/contributions/github.ts';
import { renderWorld } from '../src/lib/render/index.ts';

const { values } = parseArgs({
  options: {
    user: { type: 'string' },
    options: { type: 'string', default: '' },
    out: { type: 'string', default: 'contribution-world.svg' },
    demo: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log('Usage: node scripts/generate.ts (--user <login> | --demo) [--options "<query>"] [--out file.svg]');
  process.exit(0);
}

const out = values.out ?? 'contribution-world.svg';
if (!out.endsWith('.svg')) {
  console.error('--out must be an .svg path');
  process.exit(2);
}

const config = configFromParams(new URLSearchParams(values.options ?? ''));
const now = new Date();

try {
  let series;
  if (values.demo) {
    series = createDemoSeries(now);
  } else {
    if (!values.user) throw new Error('Pass --user <login> (or --demo for labeled sample data).');
    series = await fetchGitHubContributions(values.user, { token: process.env.GITHUB_TOKEN, now });
  }
  const { svg, clock } = renderWorld({ series, config, now });
  mkdirSync(dirname(out) || '.', { recursive: true });
  writeFileSync(out, svg);
  console.log(
    `Wrote ${out} (${(svg.length / 1024).toFixed(1)} KiB) for ${series.source === 'demo' ? 'DEMO data' : '@' + series.login}: ` +
      `${series.total} contributions, ${clock.mode} theme, options "${configToParams(config).toString()}"`,
  );
} catch (err) {
  const message = err instanceof ContributionError ? `${err.code}: ${err.message}` : err instanceof Error ? err.message : String(err);
  console.error(`GitHub Contribution Visualizer failed: ${message}`);
  process.exit(1);
}
