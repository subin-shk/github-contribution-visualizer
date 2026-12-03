/**
 * Safe SVG string building. Every text node and attribute value passes through `esc`, attribute
 * names are validated, and numbers are formatted so NaN/Infinity can never reach the output.
 * Renderers must build markup only through these helpers.
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escape text for use in SVG/XML text content or attribute values. Strips XML-invalid control chars. */
export function esc(value: unknown): string {
  return String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"']/g, (ch) => ESCAPES[ch] ?? ch);
}

/** Format a number for SVG output: finite, max 2 decimals, no "-0". */
export function num(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '0';
  const f = 10 ** decimals;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? '0' : String(r);
}

export type AttrValue = string | number | boolean | null | undefined;
export type Attrs = Record<string, AttrValue>;

const ATTR_NAME = /^[a-zA-Z_][a-zA-Z0-9_.:-]*$/;
const EVENT_ATTR = /^on/i;

export function attrs(a: Attrs): string {
  let out = '';
  for (const [key, value] of Object.entries(a)) {
    if (value === null || value === undefined || value === false) continue;
    if (!ATTR_NAME.test(key) || EVENT_ATTR.test(key)) throw new Error(`Refusing unsafe SVG attribute name: ${key}`);
    if ((key === 'href' || key === 'xlink:href') && !String(value).startsWith('#')) {
      throw new Error('Only fragment references are allowed in href');
    }
    const v = value === true ? key : typeof value === 'number' ? num(value) : esc(value);
    out += ` ${key}="${v}"`;
  }
  return out;
}

const TAG = /^[a-zA-Z][a-zA-Z0-9]*$/;
const FORBIDDEN_TAGS = new Set(['script', 'foreignobject', 'iframe', 'image', 'a']);

/** Build an element. `children` must already be safe markup (from these helpers or `text`). */
export function el(tag: string, a: Attrs = {}, children?: string | readonly string[]): string {
  if (!TAG.test(tag) || FORBIDDEN_TAGS.has(tag.toLowerCase())) throw new Error(`Refusing SVG tag: ${tag}`);
  const body = children === undefined ? '' : Array.isArray(children) ? children.join('') : (children as string);
  return body === '' && children === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${body}</${tag}>`;
}

/** A <text> element with escaped content. */
export function text(content: unknown, a: Attrs = {}): string {
  return el('text', a, esc(content));
}

/** Path data builder that formats every coordinate. */
export class PathBuilder {
  private parts: string[] = [];
  M(x: number, y: number) {
    this.parts.push(`M${num(x)} ${num(y)}`);
    return this;
  }
  L(x: number, y: number) {
    this.parts.push(`L${num(x)} ${num(y)}`);
    return this;
  }
  C(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
    this.parts.push(`C${num(x1)} ${num(y1)} ${num(x2)} ${num(y2)} ${num(x)} ${num(y)}`);
    return this;
  }
  Z() {
    this.parts.push('Z');
    return this;
  }
  get empty() {
    return this.parts.length === 0;
  }
  toString() {
    return this.parts.join('');
  }
}

export const path = () => new PathBuilder();

/** Polygon points attribute from [x, y] pairs. */
export function points(pts: ReadonlyArray<readonly [number, number]>, decimals = 2): string {
  return pts.map(([x, y]) => `${num(x, decimals)},${num(y, decimals)}`).join(' ');
}

export const FONT_STACK =
  "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
