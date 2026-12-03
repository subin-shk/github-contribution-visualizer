import { describe, expect, it } from 'vitest';
import { cloneDefaults, configFromParams } from '../src/lib/config/schema.ts';
import { buildImageUrl, buildMarkdown, buildPictureMarkup, defaultAltText, escapeAlt, isPublicBaseUrl, markdownUrl, withTheme } from '../src/lib/export/markdown.ts';
import { buildWorkflowYaml, workflowCron } from '../src/lib/export/workflow.ts';

describe('image URLs', () => {
  it('encodes user and non-default settings that round-trip to the same config', () => {
    const c = cloneDefaults();
    c.style = 'city';
    c.theme = 'auto';
    c.timeZone = 'Asia/Kathmandu';
    c.city.windows = 90;
    const url = new URL(buildImageUrl({ baseUrl: 'https://cw.example.com/', login: 'octocat', config: c }));
    expect(url.origin + url.pathname).toBe('https://cw.example.com/api/world');
    expect(url.searchParams.get('user')).toBe('octocat');
    expect(url.searchParams.get('tz')).toBe('Asia/Kathmandu');
    expect(configFromParams(url.searchParams)).toEqual(c);
  });

  it('uses the labeled demo endpoint when there is no login', () => {
    const url = new URL(buildImageUrl({ baseUrl: 'https://cw.example.com', login: null, config: cloneDefaults() }));
    expect(url.searchParams.get('demo')).toBe('1');
    expect(url.searchParams.has('user')).toBe(false);
  });

  it('rejects non-http bases', () => {
    expect(() => buildImageUrl({ baseUrl: 'javascript:alert(1)', login: 'a', config: cloneDefaults() })).toThrow();
  });

  it.each([
    ['https://contribution-world.vercel.app', true],
    ['https://example.com:8443', true],
    ['http://localhost:3000', false],
    ['http://127.0.0.1:3000', false],
    ['http://192.168.1.20', false],
    ['http://10.0.0.5', false],
    ['http://172.20.1.1', false],
    ['http://myapp.local', false],
    ['http://[::1]:3000', false],
    ['file:///tmp/x', false],
    ['not a url', false],
  ])('isPublicBaseUrl(%s) = %s', (url, expected) => {
    expect(isPublicBaseUrl(url)).toBe(expected);
  });
});

describe('Markdown', () => {
  it('builds image markdown with escaped alt text and safe parentheses', () => {
    expect(buildMarkdown('My [world]', 'https://x.example/api/world?user=a&style=city')).toBe('![My \\[world\\]](https://x.example/api/world?user=a&style=city)');
    expect(markdownUrl('https://x.example/a (b)')).toBe('https://x.example/a%20%28b%29');
    expect(escapeAlt('line\nbreak')).toBe('line break');
  });

  it('can wrap the image in a link', () => {
    expect(buildMarkdown('a', 'https://i.example/x.svg', 'https://site.example')).toBe('[![a](https://i.example/x.svg)](https://site.example)');
  });

  it('builds theme-following <picture> markup with escaped attributes', () => {
    const html = buildPictureMarkup('Tom & "Jerry"', 'https://x.example/a?theme=day&u=1', 'https://x.example/a?theme=night');
    expect(html).toContain('media="(prefers-color-scheme: dark)" srcset="https://x.example/a?theme=night"');
    expect(html).toContain('src="https://x.example/a?theme=day&amp;u=1"');
    expect(html).toContain('alt="Tom &amp; &quot;Jerry&quot;"');
  });

  it('describes demo images as demo', () => {
    expect(defaultAltText(null, cloneDefaults())).toMatch(/not real activity/);
    expect(defaultAltText('octocat', { ...cloneDefaults(), style: 'city' })).toBe("octocat's GitHub contributions as a city");
    expect(withTheme(cloneDefaults(), 'day').theme).toBe('day');
  });
});

describe('workflow export', () => {
  it('runs hourly for Auto themes and less often otherwise', () => {
    expect(workflowCron({ ...cloneDefaults(), theme: 'auto' })).toBe('0 * * * *');
    expect(workflowCron({ ...cloneDefaults(), theme: 'night' })).toBe('17 */6 * * *');
  });

  it('produces a workflow that passes settings as quoted YAML scalars', () => {
    const c = { ...cloneDefaults(), style: 'city' as const, theme: 'auto' as const, timeZone: 'Asia/Kathmandu' };
    const yaml = buildWorkflowYaml({ actionRepo: 'acme/contribution-world', login: 'octocat', config: c });
    expect(yaml).toContain('uses: acme/contribution-world@main');
    expect(yaml).toContain("username: 'octocat'");
    expect(yaml).toContain("options: 'style=city&theme=auto&tz=Asia%2FKathmandu'");
    expect(yaml).toContain("cron: '0 * * * *'");
    expect(yaml).toContain('permissions:\n  contents: write');
  });

  it('falls back to a placeholder for an invalid action repo and output path', () => {
    const yaml = buildWorkflowYaml({ actionRepo: 'bad repo; rm -rf /', login: 'octocat', config: cloneDefaults(), output: '../../etc/x.svg' });
    expect(yaml).toContain('uses: OWNER/contribution-world@main');
    expect(yaml).toContain("output: 'contribution-world.svg'");
  });
});
