'use client';

import { useState } from 'react';
import { copyText, downloadPng, downloadSvg } from '@/lib/client/files.ts';
import type { WorldConfig } from '@/lib/config/schema.ts';
import type { ContributionSeries } from '@/lib/contributions/types.ts';
import { buildImageUrl, buildMarkdown, buildPictureMarkup, defaultAltText, isPublicBaseUrl, withTheme } from '@/lib/export/markdown.ts';
import { buildWorkflowYaml, workflowCron } from '@/lib/export/workflow.ts';

interface Props {
  series: ContributionSeries | null;
  config: WorldConfig;
  svg: string;
  baseUrl: string | null;
  serverConfigured: boolean | null;
  actionRepo: string;
  /** The server has no token: offer only the self-hosted Action, which renders real data in the user's repo. */
  designOnly: boolean;
  /** Login the workflow renders: the loaded user, or (design-only) the username typed above. */
  workflowLogin: string | null;
}

type Tab = 'hosted' | 'actions';

function CopyBlock({ label, value, id }: { label: string; value: string; id: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  async function copy() {
    const ok = await copyText(value);
    setState(ok ? 'copied' : 'failed');
    if (ok) setTimeout(() => setState('idle'), 1800);
  }
  return (
    <div className="copy-block">
      <div className="copy-block__head">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        <button type="button" className="btn btn--sm" onClick={copy} aria-describedby={`${id}-status`}>
          {state === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </div>
      <textarea id={id} className="code" readOnly value={value} rows={Math.min(14, value.split('\n').length + (value.length > 90 ? 1 : 0))} onFocus={(e) => e.currentTarget.select()} spellCheck={false} />
      <span id={`${id}-status`} className="sr-only" aria-live="polite">
        {state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed. Select the text and press Ctrl+C.' : ''}
      </span>
      {state === 'failed' ? <p className="note note--warn">Your browser blocked clipboard access. The text is selectable: press Ctrl+C / ⌘C.</p> : null}
    </div>
  );
}

export function ExportPanel({ series, config, svg, baseUrl, serverConfigured, actionRepo, designOnly, workflowLogin }: Props) {
  const [chosenTab, setTab] = useState<Tab>('hosted');
  const tab: Tab = designOnly ? 'actions' : chosenTab;
  const [adaptive, setAdaptive] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);
  const [pngError, setPngError] = useState<string | null>(null);

  const isDemo = series?.source === 'demo';
  const login = series && !isDemo ? series.login : null;
  const alt = defaultAltText(login, config);
  const fileBase = login ? `contribution-world-${login}-${config.style}` : `contribution-world-demo-${config.style}`;
  const isPublic = baseUrl ? isPublicBaseUrl(baseUrl) : false;

  const imageUrl = baseUrl ? buildImageUrl({ baseUrl, login, config }) : null;
  const dayUrl = baseUrl ? buildImageUrl({ baseUrl, login, config: withTheme(config, 'day') }) : null;
  const nightUrl = baseUrl ? buildImageUrl({ baseUrl, login, config: withTheme(config, 'night') }) : null;
  const hostedSnippet = imageUrl ? (adaptive && dayUrl && nightUrl ? buildPictureMarkup(alt, dayUrl, nightUrl) : buildMarkdown(alt, imageUrl)) : '';

  async function onPng() {
    setPngBusy(true);
    setPngError(null);
    try {
      await downloadPng(svg, config.width, config.height, `${fileBase}.png`);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'PNG export failed in this browser. Download the SVG instead.');
    } finally {
      setPngBusy(false);
    }
  }

  return (
    <section id="export" className="export" aria-labelledby="export-title">
      <div className="export__head">
        <div>
          <p className="eyebrow">Export</p>
          <h2 id="export-title" className="h2">
            Put it in your profile README
          </h2>
        </div>
        <div className="export__downloads">
          <button type="button" className="btn btn--primary" onClick={() => downloadSvg(svg, `${fileBase}.svg`)}>
            Download SVG
          </button>
          <button type="button" className="btn" onClick={onPng} disabled={pngBusy}>
            {pngBusy ? 'Rendering…' : 'Download PNG'}
          </button>
        </div>
      </div>
      {pngError ? <p className="note note--warn">{pngError}</p> : null}

      {designOnly ? (
        <p className="note" role="note">
          {isDemo ? (
            <>
              The preview and downloads use <strong>demo data</strong>. Enter your username above to preview your own contributions.{' '}
            </>
          ) : (
            <>
              The preview and downloads show <strong>@{login}</strong>’s public contributions.{' '}
            </>
          )}
          For your README, add the workflow below: it renders the image in your own repository with the token GitHub gives every workflow run, and keeps it up to date.
        </p>
      ) : isDemo ? (
        <p className="note note--demo" role="note">
          You are exporting <strong>demo data</strong>. The image is stamped “DEMO DATA · not real GitHub activity”. Generate with your username to export your real contributions.
        </p>
      ) : null}

      {designOnly ? null : (
      <div className="tabs" role="tablist" aria-label="README export method">
        {(
          [
            ['hosted', 'Hosted image URL'],
            ['actions', 'GitHub Actions (self-hosted file)'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`panel-${value}`}
            tabIndex={tab === value ? 0 : -1}
            className="tabs__tab"
            onClick={() => setTab(value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                const next = tab === 'hosted' ? 'actions' : 'hosted';
                setTab(next);
                document.getElementById(`tab-${next}`)?.focus();
              }
            }}
          >
            {label}
          </button>
        ))}
      </div>
      )}

      {tab === 'hosted' ? (
        <div role="tabpanel" id="panel-hosted" aria-labelledby="tab-hosted" className="tabpanel">
          <p className="lead-sm">
            This deployment renders the image on request at <code>/api/world</code>. The URL encodes your settings, so your README always shows this exact design with fresh data.
          </p>
          {!imageUrl ? null : !isPublic ? (
            <p className="note note--warn" role="note">
              <strong>This URL won’t work on GitHub yet.</strong> It points at <code>{new URL(imageUrl).host}</code>, which is only reachable from your machine. Deploy this app
              (see <a href="#how-it-works">How it works</a>) or use the GitHub Actions method, then copy the Markdown from the deployed site.
            </p>
          ) : serverConfigured === false && !isDemo ? (
            <p className="note note--warn" role="note">
              This server has no <code>GITHUB_TOKEN</code>, so the hosted image would show an error card instead of your contributions.
            </p>
          ) : null}
          {imageUrl ? (
            <>
              <CopyBlock id="md-hosted" label={adaptive ? 'README markup (follows the viewer’s GitHub theme)' : 'README Markdown'} value={hostedSnippet} />
              <CopyBlock id="url-hosted" label="Image URL" value={imageUrl} />
              <label className="check">
                <input type="checkbox" checked={adaptive} onChange={(e) => setAdaptive(e.target.checked)} />
                Match each viewer’s GitHub light/dark theme instead (uses a <code>&lt;picture&gt;</code> with Day and Night images)
              </label>
            </>
          ) : (
            <p className="note">Preparing URL…</p>
          )}
          {config.theme === 'auto' ? (
            <p className="note">
              <strong>About Auto:</strong> a README image can’t run code or see the viewer’s clock. The server picks Day or Night when the image is requested, using{' '}
              <code>{config.timeZone}</code> ({String(config.dayStart).padStart(2, '0')}:00 → day, {String(config.nightStart).padStart(2, '0')}:00 → night). It caches the image at
              most until the next switch, but GitHub’s image proxy may keep a copy a little longer, so expect the change within roughly an hour, not to the minute.
            </p>
          ) : null}
        </div>
      ) : (
        <div role={designOnly ? undefined : 'tabpanel'} id="panel-actions" aria-labelledby={designOnly ? undefined : 'tab-actions'} className="tabpanel">
          {workflowLogin ? (
            <>
              <ol className="steps">
                <li>
                  In your profile repository (<code>{workflowLogin}/{workflowLogin}</code>), add this file as <code>.github/workflows/contribution-world.yml</code>.
                </li>
                <li>Run it once from the Actions tab (“Run workflow”). It commits <code>contribution-world.svg</code> to the repository.</li>
                <li>Add the Markdown below to your README.</li>
              </ol>
              <CopyBlock id="wf-yaml" label="Workflow" value={buildWorkflowYaml({ actionRepo, login: workflowLogin, config })} />
              <CopyBlock id="md-actions" label="README Markdown" value={buildMarkdown(defaultAltText(workflowLogin, config), './contribution-world.svg')} />
              <p className="note">
                The workflow re-renders on a schedule (<code>{workflowCron(config)}</code>
                {config.theme === 'auto' ? ', hourly, so Auto mode can switch' : ''}). GitHub may delay scheduled runs and pauses them in repositories with no activity for 60 days.
                {actionRepo.startsWith('OWNER/') ? (
                  <>
                    {' '}
                    Replace <code>OWNER/contribution-world</code> with the repository where you host this project, or set <code>NEXT_PUBLIC_ACTION_REPO</code>.
                  </>
                ) : null}
              </p>
            </>
          ) : (
            <p className="note">
              {designOnly ? 'Enter your GitHub username above to get a workflow for your account.' : 'Generate with your GitHub username first. The workflow renders a specific account’s contributions.'}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
