import { dateRange, weekday } from '../util/dates.ts';
import { createRng } from '../util/random.ts';
import { normalizeSeries, yearWindow } from './normalize.ts';
import type { ContributionSeries } from './types.ts';

export const DEMO_LOGIN = 'demo';

/**
 * Synthetic, clearly-labeled sample activity (source: 'demo'). Realistic shape: busier weekdays,
 * quiet weekends, streaks, a few idle stretches and occasional spikes. Deterministic per seed.
 * Renderers stamp "DEMO DATA" on anything produced from it.
 */
export function createDemoSeries(now: Date = new Date(), seed = 'contribution-world'): ContributionSeries {
  const rng = createRng(seed);
  const { start, end } = yearWindow(now);
  let momentum = 0.5;
  let idleLeft = 0;
  const days = dateRange(start, end).map((date, i) => {
    momentum = Math.min(1, Math.max(0.05, momentum + (rng() - 0.5) * 0.25));
    if (idleLeft > 0) {
      idleLeft--;
      return { date, count: 0 };
    }
    if (rng() < 0.012) idleLeft = 2 + Math.floor(rng() * 6);
    const dow = weekday(date);
    const weekend = dow === 0 || dow === 6;
    const season = 0.75 + 0.25 * Math.sin((i / 365) * Math.PI * 2 + 1.2);
    const active = rng() < (weekend ? 0.35 : 0.85);
    if (!active) return { date, count: 0 };
    let count = Math.round(rng() * 9 * momentum * season * (weekend ? 0.5 : 1) + 1);
    if (rng() < 0.03) count += 12 + Math.round(rng() * 22);
    return { date, count };
  });
  return normalizeSeries({ login: DEMO_LOGIN, name: 'Demo data', source: 'demo', start, end, days, fetchedAt: now.toISOString() });
}
