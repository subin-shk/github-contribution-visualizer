'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { cloneDefaults, type VisualizationStyle, type WorldConfig } from '@/lib/config/schema.ts';
import { createDemoSeries } from '@/lib/contributions/demo.ts';
import { ContributionError, errorMessage } from '@/lib/contributions/errors.ts';
import { fetchPublicSeries } from '@/lib/contributions/public-api.ts';
import type { ContributionSeries } from '@/lib/contributions/types.ts';
import { sliceRange } from '@/lib/contributions/normalize.ts';
import { normalizeUsername } from '@/lib/contributions/username.ts';
import { renderWorld } from '@/lib/render/index.ts';
import { errorFromResponse, generatorReducer, initialState, loadPersisted, persistState } from '@/lib/state/generator.ts';
import { formatZoned, isValidTimeZone } from '@/lib/theme/timezone.ts';
import { ControlPanel } from './ControlPanel.tsx';
import { Segmented } from './controls.tsx';
import { ExportPanel } from './ExportPanel.tsx';
import { Gallery } from './Gallery.tsx';
import { Preview } from './Preview.tsx';
import { StyleSelector } from './StyleSelector.tsx';

const ACTION_REPO = process.env.NEXT_PUBLIC_ACTION_REPO || 'subin-shk/github-contribution-visualizer';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || null;
/** Static build (GitHub Pages): there is no server, so the page is design-only from the start. */
const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_EXPORT === '1';

function isSeries(value: unknown): value is ContributionSeries {
  const s = value as ContributionSeries | null;
  return !!s && typeof s.login === 'string' && Array.isArray(s.days) && s.days.every((d) => typeof d.date === 'string' && typeof d.count === 'number');
}

/** Thumbnail config: same look, small canvas, no chrome. */
function thumbConfig(config: WorldConfig, style: VisualizationStyle): WorldConfig {
  return { ...config, style, width: 480, height: 200, showTitle: false, showAxes: false, showGrid: false, showDateMarkers: false };
}

const noSubscribe = () => () => {};

export function Generator() {
  const [state, dispatch] = useReducer(generatorReducer, undefined, initialState);
  const [now, setNow] = useState(() => new Date());
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(STATIC_SITE ? false : null);
  const baseUrl = useSyncExternalStore(noSubscribe, () => SITE_URL ?? window.location.origin, () => SITE_URL);
  const abortRef = useRef<AbortController | null>(null);
  const { config, series, hydrated } = state;

  // Restore settings, default the time zone to the browser's, start on labeled demo data.
  useEffect(() => {
    const saved = loadPersisted(window.localStorage);
    const config = saved?.config ?? cloneDefaults();
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!saved && isValidTimeZone(browserZone)) config.timeZone = browserZone;
    dispatch({ type: 'hydrate', username: saved?.username ?? '', config, series: createDemoSeries(new Date()) });
    if (STATIC_SITE) return;
    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { githubConfigured?: boolean } | null) => setServerConfigured(body ? Boolean(body.githubConfigured) : null))
      .catch(() => setServerConfigured(null));
  }, []);

  useEffect(() => {
    if (hydrated) persistState(window.localStorage, state);
  }, [hydrated, state]);

  // Keep the Auto theme honest: re-evaluate against the real clock every 30 s.
  useEffect(() => {
    if (config.theme !== 'auto') return;
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [config.theme]);

  const result = useMemo(
    () => (series ? renderWorld({ series, config, now, hourOverride: state.previewHour, idPrefix: 'pv' }) : null),
    [series, config, now, state.previewHour],
  );

  // Thumbnails depend only on look-defining settings, so slider drags elsewhere stay cheap.
  const thumbKey = `${config.palette}|${config.accent}|${config.theme}|${config.timeZone}|${config.dayStart}|${config.nightStart}|${config.range}|${config.background}|${result?.clock.mode}`;
  const thumbnails = useMemo(() => {
    if (!series) return { mountains: '', city: '', graph: '' };
    const opts = { series, now, hourOverride: state.previewHour };
    return {
      mountains: renderWorld({ ...opts, config: thumbConfig(config, 'mountains'), idPrefix: 'tm' }).svg,
      city: renderWorld({ ...opts, config: thumbConfig(config, 'city'), idPrefix: 'tc' }).svg,
      graph: renderWorld({ ...opts, config: { ...thumbConfig(config, 'graph'), range: '30d' }, idPrefix: 'tg' }).svg,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when thumbKey changes
  }, [series, thumbKey]);

  const generate = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault();
      const login = normalizeUsername(state.username);
      if (!login) {
        dispatch({ type: 'loadError', code: 'INVALID_USERNAME', message: errorMessage('INVALID_USERNAME') });
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      dispatch({ type: 'loadStart' });
      // No server token (e.g. GitHub Pages): preview from the public calendar in the browser.
      // The README image still comes from the workflow, which works even if this preview fails.
      if (serverConfigured === false) {
        try {
          dispatch({ type: 'loadSuccess', series: await fetchPublicSeries(login, controller.signal) });
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
          const code = err instanceof ContributionError ? err.code : 'NETWORK_ERROR';
          dispatch({
            type: 'loadError',
            code,
            message: code === 'NOT_FOUND' ? errorMessage('NOT_FOUND') : 'The preview service didn’t respond. Your workflow below still works: it reads GitHub directly.',
          });
        }
        return;
      }
      try {
        const res = await fetch(`/api/contributions?user=${encodeURIComponent(login)}`, { signal: controller.signal });
        const body: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          dispatch(errorFromResponse(res.status, body));
          return;
        }
        const next = (body as { series?: unknown } | null)?.series;
        if (!isSeries(next)) {
          dispatch({ type: 'loadError', code: 'CLIENT', message: 'The server returned data in an unexpected format.' });
          return;
        }
        dispatch({ type: 'loadSuccess', series: next });
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        dispatch({ type: 'loadError', code: 'NETWORK_ERROR', message: 'Could not reach this site’s server. Check your connection and try again.' });
      }
    },
    [state.username, serverConfigured],
  );

  const showDemo = () => {
    abortRef.current?.abort();
    dispatch({ type: 'showDemo', series: createDemoSeries(new Date()) });
  };

  const applyPreset = (params: string) => {
    dispatch({ type: 'applyPreset', params });
    document.getElementById('preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isDemo = series?.source === 'demo';
  /** No GITHUB_TOKEN on the server: the site is a designer, and real data comes from the Action. */
  const designOnly = serverConfigured === false;
  const previewLogin = series && !isDemo ? series.login : null;
  // Design-only: the workflow follows the username field, even if the preview service is down,
  // but never a username that was just reported as not existing.
  const typedLogin = state.error?.code === 'NOT_FOUND' ? null : normalizeUsername(state.username);
  const workflowLogin = designOnly ? (typedLogin ?? previewLogin) : previewLogin;
  const zoneClock = config.theme === 'auto' ? formatZoned(now, config.timeZone) : null;
  const clock = result?.clock;

  return (
    <>
      <form className="lookup" onSubmit={generate} aria-describedby="lookup-help">
        <label htmlFor="username" className="lookup__label">
          GitHub username
        </label>
        <div className="lookup__row">
          <div className="lookup__field">
            <span aria-hidden="true">@</span>
            <input
              id="username"
              name="username"
              value={state.username}
              onChange={(e) => dispatch({ type: 'setUsername', username: e.target.value })}
              placeholder="octocat"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={40}
              aria-invalid={state.error?.code === 'INVALID_USERNAME' || undefined}
            />
          </div>
          <button type="submit" className="btn btn--primary btn--lg" disabled={state.status === 'loading'}>
            {state.status === 'loading' ? 'Generating…' : 'Generate'}
          </button>
        </div>
        <p id="lookup-help" className="lookup__help">
          {designOnly
            ? 'Previews your public contribution calendar (only the username is sent, to a public contributions API). Your README image is rendered by a GitHub Action in your own repository.'
            : 'Reads public contribution counts for the last year from GitHub’s GraphQL API.'}{' '}
          {isDemo ? null : (
            <button type="button" className="link-btn" onClick={showDemo}>
              Switch to demo data
            </button>
          )}
        </p>

      </form>

      {state.error ? (
        <div className="alert" role="alert">
          <strong>{state.error.code === 'NOT_FOUND' ? 'User not found.' : state.error.code === 'INVALID_USERNAME' ? 'Invalid username.' : state.error.code === 'RATE_LIMITED' ? 'Rate limited.' : 'Couldn’t load contributions.'}</strong> {state.error.message}
          {series ? <span className="alert__sub"> Still showing {isDemo ? 'demo data' : `@${series.login}`}.</span> : null}
        </div>
      ) : null}

      <section className="choose" aria-labelledby="choose-title">
        <h2 id="choose-title" className="sr-only">
          Choose a visualization
        </h2>
        <StyleSelector value={config.style} onChange={(style) => dispatch({ type: 'patch', patch: style === 'graph' ? { style, range: '30d' } : { style } })} thumbnails={thumbnails} />
      </section>

      <section id="preview" className="workspace" aria-label="Preview and customization">
        <div className="workspace__main">
          <div className="toolbar">
            <span className={`badge ${isDemo ? 'badge--demo' : 'badge--live'}`}>
              {isDemo ? (
                <>Demo data · not real activity</>
              ) : series ? (
                <>
                  <span className="badge__dot" aria-hidden="true" />
                  @{series.login} · live from GitHub
                </>
              ) : (
                'Loading…'
              )}
            </span>
            <div className="toolbar__controls">
              <Segmented
                label="Date range"
                hideLabel
                size="sm"
                value={config.range}
                onChange={(range) => dispatch({ type: 'patch', patch: { range } })}
                options={[
                  { value: '30d', label: '30 days' },
                  { value: '1y', label: '1 year' },
                ]}
              />
              <Segmented
                label="Theme"
                hideLabel
                size="sm"
                value={config.theme}
                onChange={(theme) => dispatch({ type: 'patch', patch: { theme } })}
                options={[
                  { value: 'day', label: 'Day' },
                  { value: 'night', label: 'Night' },
                  { value: 'auto', label: 'Auto' },
                ]}
              />
            </div>
          </div>

          {result ? (
            <Preview
              svg={result.svg}
              width={result.width}
              height={result.height}
              targets={result.targets}
              alt={isDemo ? 'Preview of demo data (not real GitHub activity)' : `Preview of @${series?.login}'s contributions`}
              busy={state.status === 'loading'}
            />
          ) : (
            <div className="preview__frame preview__placeholder" style={{ aspectRatio: `${config.width} / ${config.height}` }} aria-hidden="true" />
          )}

          <div className="preview-meta">
            {series ? (
              <span>
                <strong>{sliceRange(series, config.range).total.toLocaleString('en-US')}</strong> contributions · {config.range === '30d' ? 'last 30 days' : 'last 12 months'}
                {series.filledDays > 0 && !isDemo ? ` · ${series.filledDays} day(s) missing upstream, shown as zero` : ''}
              </span>
            ) : null}
            {clock?.reason === 'auto' ? (
              <span>
                Auto: <strong>{clock.mode === 'day' ? 'Day' : 'Night'}</strong> ·{' '}
                {state.previewHour !== null ? `previewing ${String(Math.floor(state.previewHour)).padStart(2, '0')}:${String(Math.round((state.previewHour % 1) * 60)).padStart(2, '0')}` : zoneClock} in{' '}
                {config.timeZone}
              </span>
            ) : null}
            <span className="preview-meta__hint">Hover or focus the image and use arrow keys to inspect days</span>
          </div>
        </div>

        <aside className="workspace__panel">
          <ControlPanel config={config} dispatch={dispatch} previewHour={state.previewHour} zoneClock={zoneClock} />
        </aside>

        <div className="workspace__export">
          {result ? <ExportPanel series={series} config={config} svg={result.svg} baseUrl={baseUrl} serverConfigured={serverConfigured} actionRepo={ACTION_REPO} designOnly={designOnly} workflowLogin={workflowLogin} /> : null}
        </div>
      </section>

      <Gallery onApply={applyPreset} ready={hydrated} />
    </>
  );
}
