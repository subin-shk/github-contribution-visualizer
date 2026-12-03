/**
 * GitHub usernames: 1–39 characters, alphanumerics and hyphens, no leading or trailing hyphen.
 * (A few legacy accounts contain consecutive hyphens, so those are tolerated.)
 */
const USERNAME = /^[a-z\d][a-z\d-]{0,38}$/i;

export function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().replace(/^@/, '');
  if (value.endsWith('-')) return null;
  return USERNAME.test(value) ? value : null;
}
