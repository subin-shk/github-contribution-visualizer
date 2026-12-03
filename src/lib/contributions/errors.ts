export type ContributionErrorCode =
  | 'INVALID_USERNAME'
  | 'NOT_FOUND'
  | 'NOT_CONFIGURED'
  | 'AUTH_FAILED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'NETWORK_ERROR';

const STATUS: Record<ContributionErrorCode, number> = {
  INVALID_USERNAME: 400,
  NOT_FOUND: 404,
  NOT_CONFIGURED: 503,
  AUTH_FAILED: 502,
  RATE_LIMITED: 429,
  UPSTREAM_ERROR: 502,
  NETWORK_ERROR: 504,
};

/** User-facing messages. Never include tokens or raw upstream payloads. */
const MESSAGES: Record<ContributionErrorCode, string> = {
  INVALID_USERNAME:
    'That is not a valid GitHub username. Usernames use letters, numbers and single hyphens (max 39 characters).',
  NOT_FOUND: 'No GitHub user with that username was found.',
  NOT_CONFIGURED:
    'This server has no GitHub token configured, so it cannot read contribution data. Set GITHUB_TOKEN on the server, or explore with demo data.',
  AUTH_FAILED: "The server's GitHub token was rejected. The site owner needs to replace GITHUB_TOKEN.",
  RATE_LIMITED: "GitHub's API rate limit was reached. Please try again in a few minutes.",
  UPSTREAM_ERROR: 'GitHub returned an unexpected response. Please try again shortly.',
  NETWORK_ERROR: 'Could not reach GitHub. Please try again shortly.',
};

export class ContributionError extends Error {
  readonly code: ContributionErrorCode;
  readonly status: number;
  /** Seconds until a retry is sensible (rate limits), when known. */
  readonly retryAfter: number | undefined;

  constructor(code: ContributionErrorCode, options: { retryAfter?: number; cause?: unknown } = {}) {
    super(MESSAGES[code], { cause: options.cause });
    this.name = 'ContributionError';
    this.code = code;
    this.status = STATUS[code];
    this.retryAfter = options.retryAfter;
  }

  toJSON(): ApiErrorBody {
    return { error: { code: this.code, message: this.message, retryAfter: this.retryAfter } };
  }
}

export interface ApiErrorBody {
  error: { code: ContributionErrorCode; message: string; retryAfter?: number };
}

export function errorMessage(code: ContributionErrorCode): string {
  return MESSAGES[code];
}
