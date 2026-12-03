import { cloneDefaults, configFromParams, configToParams, sanitizeConfig, type WorldConfig } from '../config/schema.ts';
import type { ApiErrorBody, ContributionErrorCode } from '../contributions/errors.ts';
import type { ContributionSeries } from '../contributions/types.ts';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface GeneratorState {
  username: string;
  config: WorldConfig;
  /** The data being visualized. Demo data is only ever present with source === 'demo'. */
  series: ContributionSeries | null;
  status: LoadStatus;
  error: { code: ContributionErrorCode | 'CLIENT'; message: string } | null;
  /** Local hour (in config.timeZone) to preview for Auto themes; null = follow the real clock. */
  previewHour: number | null;
  /** True once browser-only state (storage, time zone) has been applied. */
  hydrated: boolean;
}

export type GeneratorAction =
  | { type: 'setUsername'; username: string }
  | { type: 'clearError' }
  | { type: 'patch'; patch: Partial<WorldConfig> }
  | { type: 'patchMountains'; patch: Partial<WorldConfig['mountains']> }
  | { type: 'patchCity'; patch: Partial<WorldConfig['city']> }
  | { type: 'patchGraph'; patch: Partial<WorldConfig['graph']> }
  | { type: 'applyPreset'; params: string }
  | { type: 'reset' }
  | { type: 'loadStart' }
  | { type: 'loadSuccess'; series: ContributionSeries }
  | { type: 'loadError'; code: ContributionErrorCode | 'CLIENT'; message: string }
  | { type: 'showDemo'; series: ContributionSeries }
  | { type: 'setPreviewHour'; hour: number | null }
  | { type: 'hydrate'; username: string; config: WorldConfig; series: ContributionSeries };

export function initialState(): GeneratorState {
  return { username: '', config: cloneDefaults(), series: null, status: 'idle', error: null, previewHour: null, hydrated: false };
}

/** Re-validate so every state transition yields a config the renderer and URL codec accept. */
const valid = (config: WorldConfig) => sanitizeConfig(config);

export function generatorReducer(state: GeneratorState, action: GeneratorAction): GeneratorState {
  switch (action.type) {
    case 'setUsername':
      return { ...state, username: action.username };
    case 'clearError':
      return { ...state, status: state.status === 'error' ? 'idle' : state.status, error: null };
    case 'patch':
      return { ...state, config: valid({ ...state.config, ...action.patch }) };
    case 'patchMountains':
      return { ...state, config: valid({ ...state.config, mountains: { ...state.config.mountains, ...action.patch } }) };
    case 'patchCity':
      return { ...state, config: valid({ ...state.config, city: { ...state.config.city, ...action.patch } }) };
    case 'patchGraph':
      return { ...state, config: valid({ ...state.config, graph: { ...state.config.graph, ...action.patch } }) };
    case 'applyPreset': {
      // Presets change look, not the user's chosen time zone or transition hours.
      const preset = configFromParams(new URLSearchParams(action.params));
      return {
        ...state,
        config: valid({ ...preset, timeZone: state.config.timeZone, dayStart: state.config.dayStart, nightStart: state.config.nightStart }),
      };
    }
    case 'reset': {
      // Reset settings, keep the loaded data and the user's time zone.
      const config = cloneDefaults();
      config.timeZone = state.config.timeZone;
      return { ...state, config, previewHour: null };
    }
    case 'loadStart':
      return { ...state, status: 'loading', error: null };
    case 'loadSuccess':
      return { ...state, status: 'ready', error: null, series: action.series };
    case 'loadError':
      // Keep showing whatever was on screen before; the error banner says what failed.
      return { ...state, status: 'error', error: { code: action.code, message: action.message } };
    case 'showDemo':
      return { ...state, status: 'ready', error: null, series: action.series };
    case 'setPreviewHour':
      return { ...state, previewHour: action.hour === null ? null : Math.min(23.99, Math.max(0, action.hour)) };
    case 'hydrate':
      return { ...state, username: action.username, config: valid(action.config), series: action.series, status: 'ready', hydrated: true };
  }
}

// ---------------------------------------------------------------------------
// Persistence: settings and username only. Contribution data is never stored.
// ---------------------------------------------------------------------------

export const STORAGE_KEY = 'contribution-world:v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function persistState(storage: StorageLike, state: Pick<GeneratorState, 'username' | 'config'>): void {
  try {
    const payload = { username: state.username, params: configToParams(state.config, { complete: true }).toString() };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage full or disabled: persistence is best-effort.
  }
}

export function loadPersisted(storage: StorageLike): { username: string; config: WorldConfig } | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { username?: unknown; params?: unknown };
    if (typeof parsed !== 'object' || parsed === null) return null;
    return {
      username: typeof parsed.username === 'string' ? parsed.username.slice(0, 40) : '',
      config: configFromParams(new URLSearchParams(typeof parsed.params === 'string' ? parsed.params : '')),
    };
  } catch {
    return null;
  }
}

/** Turn a failed /api/contributions response into a reducer action. */
export function errorFromResponse(status: number, body: unknown): Extract<GeneratorAction, { type: 'loadError' }> {
  const err = (body as ApiErrorBody | null)?.error;
  if (err && typeof err.code === 'string' && typeof err.message === 'string') {
    return { type: 'loadError', code: err.code, message: err.message };
  }
  return { type: 'loadError', code: 'CLIENT', message: `Unexpected response from the server (HTTP ${status}).` };
}
