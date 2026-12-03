import { configToParams, type WorldConfig } from '../config/schema.ts';

export const IMAGE_ENDPOINT = '/api/world';

const STYLE_NOUN = { mountains: 'mountain range', city: 'city', graph: 'graph' } as const;

export interface ImageUrlInput {
  baseUrl: string;
  /** GitHub login, or null for the explicitly-labeled demo image. */
  login: string | null;
  config: WorldConfig;
}

/** Absolute URL of the hosted image for these settings. Throws on a non-http(s) base. */
export function buildImageUrl({ baseUrl, login, config }: ImageUrlInput): string {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:' && base.protocol !== 'http:') throw new Error('Image base URL must be http(s)');
  const url = new URL(IMAGE_ENDPOINT, base);
  if (login) url.searchParams.set('user', login);
  else url.searchParams.set('demo', '1');
  for (const [k, v] of configToParams(config)) url.searchParams.set(k, v);
  return url.toString();
}

const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|\[?f[cd][0-9a-f]{2}:.*)$/i;

/**
 * Whether GitHub's image proxy could plausibly fetch from this origin. Loopback, private and
 * link-local addresses can never work in a README; we say so instead of handing out a dead URL.
 */
export function isPublicBaseUrl(baseUrl: string): boolean {
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return !PRIVATE_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

/** Escape text for Markdown image alt text. */
export function escapeAlt(alt: string): string {
  return alt
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\[\]])/g, '\\$1')
    .trim();
}

/** Make a URL safe inside Markdown link parentheses. */
export function markdownUrl(url: string): string {
  return url.replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

export function buildMarkdown(alt: string, url: string, link?: string): string {
  const image = `![${escapeAlt(alt)}](${markdownUrl(url)})`;
  return link ? `[${image}](${markdownUrl(link)})` : image;
}

const escapeHtmlAttr = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * GitHub-supported <picture> markup that follows the *viewer's* GitHub color scheme. This is the
 * only way a README image can react to the person looking at it; it needs two rendered images.
 */
export function buildPictureMarkup(alt: string, dayUrl: string, nightUrl: string): string {
  return [
    '<picture>',
    `  <source media="(prefers-color-scheme: dark)" srcset="${escapeHtmlAttr(nightUrl)}">`,
    `  <source media="(prefers-color-scheme: light)" srcset="${escapeHtmlAttr(dayUrl)}">`,
    `  <img alt="${escapeHtmlAttr(alt)}" src="${escapeHtmlAttr(dayUrl)}">`,
    '</picture>',
  ].join('\n');
}

export function defaultAltText(login: string | null, config: WorldConfig): string {
  const what = STYLE_NOUN[config.style];
  return login ? `${login}'s GitHub contributions as a ${what}` : `Demo contribution ${what} (not real activity)`;
}

export function withTheme(config: WorldConfig, theme: 'day' | 'night'): WorldConfig {
  return { ...config, theme };
}
