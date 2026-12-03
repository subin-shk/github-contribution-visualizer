import { normalizeSeries } from '../src/lib/contributions/normalize.ts';
import type { ContributionSeries } from '../src/lib/contributions/types.ts';
import { addDays } from '../src/lib/util/dates.ts';

/** Build a series ending on `end` from an array of counts (oldest first). */
export function seriesFrom(counts: number[], options: { end?: string; login?: string; name?: string | null; source?: 'github' | 'demo' } = {}): ContributionSeries {
  const end = options.end ?? '2026-12-03';
  const start = addDays(end, -(counts.length - 1));
  return normalizeSeries({
    login: options.login ?? 'octocat',
    name: options.name ?? null,
    source: options.source ?? 'github',
    start,
    end,
    days: counts.map((count, i) => ({ date: addDays(start, i), count })),
    fetchedAt: '2026-12-03T12:00:00.000Z',
  });
}

/** Deterministic pseudo-random year of counts with zeros and spikes. */
export function sampleYear(): number[] {
  return Array.from({ length: 365 }, (_, i) => (i % 11 === 0 ? 0 : i % 97 === 0 ? 80 : (i * 7) % 13));
}

/**
 * Minimal XML well-formedness check: balanced tags, attributes quoted, no raw '<' in text and
 * only known entities. Enough to catch broken markup or unescaped user input.
 */
export function assertWellFormedXml(xml: string): void {
  const stack: string[] = [];
  const tag = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(xml))) {
    const between = xml.slice(last, m.index);
    if (between.includes('<') || between.includes('>')) throw new Error(`Malformed markup near: ${between.slice(0, 80)}`);
    if (/&(?!(amp|lt|gt|quot|#39);)/.test(between)) throw new Error(`Bare ampersand in text: ${between.slice(0, 80)}`);
    if (/&(?!(amp|lt|gt|quot|#39);)/.test(m[3] ?? '')) throw new Error(`Bare ampersand in attribute: ${m[0].slice(0, 80)}`);
    last = tag.lastIndex;
    const [, closing, name, , selfClosing] = m;
    if (selfClosing) continue;
    if (closing) {
      const open = stack.pop();
      if (open !== name) throw new Error(`Mismatched </${name}>, expected </${open}>`);
    } else {
      stack.push(name!);
    }
  }
  if (xml.slice(last).trim()) throw new Error('Trailing content after root element');
  if (stack.length) throw new Error(`Unclosed tags: ${stack.join(', ')}`);
}
