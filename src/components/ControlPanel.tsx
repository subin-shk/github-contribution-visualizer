'use client';

import { useMemo, type Dispatch } from 'react';
import { PALETTE_IDS, PALETTES } from '@/lib/config/palettes.ts';
import { LIMITS, normalizeHexColor, type WorldConfig } from '@/lib/config/schema.ts';
import type { GeneratorAction } from '@/lib/state/generator.ts';
import { isValidTimeZone, listTimeZones } from '@/lib/theme/timezone.ts';
import { HOUR_OPTIONS, Section, Segmented, Select, Slider, Toggle } from './controls.tsx';

interface Props {
  config: WorldConfig;
  dispatch: Dispatch<GeneratorAction>;
  previewHour: number | null;
  /** Live local time label in the configured zone, e.g. "14:32 GMT+5:45". */
  zoneClock: string | null;
}

const fmtHour = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

export function ControlPanel({ config, dispatch, previewHour, zoneClock }: Props) {
  const set = (patch: Partial<WorldConfig>) => dispatch({ type: 'patch', patch });
  const setM = (patch: Partial<WorldConfig['mountains']>) => dispatch({ type: 'patchMountains', patch });
  const setC = (patch: Partial<WorldConfig['city']>) => dispatch({ type: 'patchCity', patch });
  const setG = (patch: Partial<WorldConfig['graph']>) => dispatch({ type: 'patchGraph', patch });
  const scenic = config.style !== 'graph';
  /** Modern card look (mountains and city); several scenic-only settings don't apply to it. */
  const modern = scenic && config.look === 'modern';
  const zones = useMemo(() => listTimeZones(), []);
  const palette = PALETTES[config.palette];
  const sameHours = config.dayStart === config.nightStart;

  return (
    <div className="panel" aria-label="Customization">
      <div className="panel__head">
        <h2 className="panel__title">Customize</h2>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => dispatch({ type: 'reset' })}>
          Reset to defaults
        </button>
      </div>

      <Section title="Theme & time">
        <Segmented
          label="Theme"
          value={config.theme}
          onChange={(theme) => set({ theme })}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'night', label: 'Night' },
            { value: 'auto', label: 'Auto' },
          ]}
        />
        {config.theme === 'auto' ? (
          <>
            <TimeZoneField value={config.timeZone} zones={zones} onChange={(timeZone) => set({ timeZone })} />
            <div className="field-pair">
              <Select label="Day starts" value={config.dayStart} options={HOUR_OPTIONS} onChange={(dayStart) => set({ dayStart })} />
              <Select label="Night starts" value={config.nightStart} options={HOUR_OPTIONS} onChange={(nightStart) => set({ nightStart })} />
            </div>
            {sameHours ? <p className="note note--warn">Day and night start at the same hour, so the theme stays on Day.</p> : null}
            <Toggle
              label="Preview a different time"
              description={zoneClock ? `Off: follows the live clock (${zoneClock})` : undefined}
              checked={previewHour !== null}
              onChange={(on) => dispatch({ type: 'setPreviewHour', hour: on ? 12 : null })}
            />
            {previewHour !== null ? (
              <Slider label={`Local time in ${config.timeZone}`} value={previewHour} min={0} max={23.75} step={0.25} format={fmtHour} onChange={(hour) => dispatch({ type: 'setPreviewHour', hour })} />
            ) : null}
          </>
        ) : null}
      </Section>

      <Section title="Colors & light">
        <div className="palette-grid" role="radiogroup" aria-label="Color palette">
          {PALETTE_IDS.map((id) => {
            const p = PALETTES[id];
            return (
              <label key={id} className={`swatch${config.palette === id ? ' is-selected' : ''}`} title={p.label}>
                <input type="radio" name="palette" className="sr-only" checked={config.palette === id} onChange={() => set({ palette: id, accent: null })} />
                <span className="swatch__chip" style={{ background: `linear-gradient(135deg, ${p.night.skyBottom} 0 40%, ${p.accent} 40% 70%, ${p.accent2} 70%)` }} aria-hidden="true" />
                <span className="swatch__label">{p.label}</span>
              </label>
            );
          })}
        </div>
        <div className="field">
          <div className="field__row">
            <label htmlFor="accent" className="field__label">
              Accent color
            </label>
            {config.accent ? (
              <button type="button" className="link-btn" onClick={() => set({ accent: null })}>
                Use palette accent
              </button>
            ) : null}
          </div>
          <div className="color-input">
            <input id="accent" type="color" value={config.accent ?? palette.accent} onChange={(e) => set({ accent: normalizeHexColor(e.target.value) })} />
            <code>{config.accent ?? `${palette.accent} (palette)`}</code>
          </div>
        </div>
        <Segmented
          label="Background"
          value={config.background}
          onChange={(background) => set({ background })}
          options={[
            { value: 'sky', label: 'Sky' },
            { value: 'solid', label: 'Solid' },
            { value: 'transparent', label: 'None', title: 'Transparent: the README page shows through' },
          ]}
        />
        {scenic && !modern ? (
          <>
            <Slider label="Lighting" value={config.lighting} min={LIMITS.lighting[0]} max={LIMITS.lighting[1]} unit="%" onChange={(lighting) => set({ lighting })} />
            <Segmented
              label="Light from"
              value={config.lightDirection}
              onChange={(lightDirection) => set({ lightDirection })}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'right', label: 'Right' },
              ]}
            />
          </>
        ) : null}
      </Section>

      {config.style === 'graph' ? (
        <Section title="Graph">
          <Slider label="Line smoothing" value={config.graph.curve} min={0} max={100} unit="%" onChange={(curve) => setG({ curve })} />
          <Toggle label="Point per day" description="Shown when days are far enough apart" checked={config.graph.points} onChange={(points) => setG({ points })} />
          <Toggle label="Area fill" checked={config.graph.area} onChange={(area) => setG({ area })} />
        </Section>
      ) : config.style === 'mountains' ? (
        <Section title="Mountains">
          <LookField value={config.look} onChange={(look) => set({ look })} />
          {modern ? null : (
          <Slider label="Mountain layers" value={config.mountains.layers} min={LIMITS.layers[0]} max={LIMITS.layers[1]} onChange={(layers) => setM({ layers })} />
          )}
          <Slider label="Peak smoothness" value={config.mountains.smoothness} min={0} max={100} unit="%" onChange={(smoothness) => setM({ smoothness })} />
          {modern ? null : (
            <>
              <Slider label="Forest density" value={config.mountains.forest} min={0} max={100} unit="%" onChange={(forest) => setM({ forest })} />
              <Slider label="Atmospheric glow" value={config.mountains.glow} min={0} max={100} unit="%" onChange={(glow) => setM({ glow })} />
            </>
          )}
          <Toggle label="Snowcaps" description={modern ? 'Above 60% of the tallest peak' : 'On peaks above the snowline'} checked={config.mountains.snowcaps} onChange={(snowcaps) => setM({ snowcaps })} />
        </Section>
      ) : (
        <Section title="City">
          <LookField value={config.look} onChange={(look) => set({ look })} />
          {!modern ? (
          <Select
            label="Building shapes"
            value={config.city.shape}
            onChange={(shape) => setC({ shape })}
            options={[
              { value: 'mixed', label: 'Mixed: houses, blocks, towers' },
              { value: 'blocks', label: 'Blocks' },
              { value: 'towers', label: 'Slender towers' },
              { value: 'setbacks', label: 'Setback skyscrapers' },
            ]}
          />
          ) : null}
          <Slider label="Building height" value={config.city.heightScale} min={LIMITS.heightScale[0]} max={LIMITS.heightScale[1]} unit="%" onChange={(heightScale) => setC({ heightScale })} />
          <Slider label="Building density" value={config.city.density} min={LIMITS.density[0]} max={LIMITS.density[1]} unit="%" onChange={(density) => setC({ density })} />
          <Slider label="Lit windows at night" value={config.city.windows} min={0} max={100} unit="%" onChange={(windows) => setC({ windows })} />
          {!modern ? (
          <Segmented
            label="Skyline"
            value={config.city.skyline}
            onChange={(skyline) => setC({ skyline })}
            options={[
              { value: 'none', label: 'None' },
              { value: 'silhouette', label: 'Silhouette' },
              { value: 'layered', label: 'Layered' },
            ]}
          />
          ) : null}
          <Slider label="Rotation" value={config.city.rotation} min={LIMITS.rotation[0]} max={LIMITS.rotation[1]} unit="°" onChange={(rotation) => setC({ rotation })} />
          <Slider label="Camera tilt" value={config.city.tilt} min={LIMITS.tilt[0]} max={LIMITS.tilt[1]} unit="°" onChange={(tilt) => setC({ tilt })} />
          {!modern ? (
            <>
              <Toggle label="Parks on quiet days" description="Zero-contribution lots become parks" checked={config.city.parks} onChange={(parks) => setC({ parks })} />
              <Toggle label="Street lamps & trees" checked={config.city.streetDecor} onChange={(streetDecor) => setC({ streetDecor })} />
            </>
          ) : null}
        </Section>
      )}

      <Section title="Layout & labels">
        <div className="field-pair">
          <Slider label="Width" value={config.width} min={LIMITS.width[0]} max={LIMITS.width[1]} step={10} unit="px" onChange={(width) => set({ width })} />
          <Slider label="Height" value={config.height} min={LIMITS.height[0]} max={LIMITS.height[1]} step={10} unit="px" onChange={(height) => set({ height })} />
        </div>
        {scenic ? (
        <Select
          label="Height scale"
          value={config.scale}
          onChange={(scale) => set({ scale })}
          options={[
            { value: 'sqrt', label: 'Balanced (square root)' },
            { value: 'linear', label: 'Linear (true proportions)' },
            { value: 'log', label: 'Logarithmic (flattens spikes)' },
          ]}
        />
        ) : null}
        <Toggle label="Title & labels" checked={config.showTitle} onChange={(showTitle) => set({ showTitle })} />
        <Toggle label="Axes" checked={config.showAxes} onChange={(showAxes) => set({ showAxes })} />
        {modern ? null : <Toggle label="Grid lines" checked={config.showGrid} onChange={(showGrid) => set({ showGrid })} />}
        {modern && config.style === 'city' ? null : (
          <Toggle label="Date markers" checked={config.showDateMarkers} onChange={(showDateMarkers) => set({ showDateMarkers })} />
        )}
      </Section>

      {scenic ? (
        <Section title="Scenery">
          <Toggle label="Sun, moon & stars" checked={config.celestial} onChange={(celestial) => set({ celestial })} />
          {modern ? null : <Toggle label="Clouds" checked={config.clouds} onChange={(clouds) => set({ clouds })} />}
          <Toggle
            label="Animation"
            description={
              modern
                ? 'Twinkling stars, flickering windows, a waving flag. Plays in READMEs; off for viewers who prefer reduced motion'
                : 'Twinkling stars, drifting clouds, flickering windows. Plays in READMEs; off for viewers who prefer reduced motion'
            }
            checked={config.animate}
            onChange={(animate) => set({ animate })}
          />
          <Select
            label="Season"
            value={config.season}
            options={SEASON_OPTIONS}
            onChange={(season) => set({ season })}
          />
          {config.season === 'auto' ? (
            <Segmented
              label="Hemisphere"
              value={config.hemisphere}
              onChange={(hemisphere) => set({ hemisphere })}
              options={[
                { value: 'north', label: 'North' },
                { value: 'south', label: 'South' },
              ]}
            />
          ) : null}
        </Section>
      ) : null}
    </div>
  );
}

const SEASON_OPTIONS: ReadonlyArray<{ value: WorldConfig['season']; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'auto', label: 'Auto (follows the month)' },
  { value: 'winter', label: 'Winter: falling snow' },
  { value: 'spring', label: 'Spring: drifting petals' },
  { value: 'summer', label: 'Summer: fireflies' },
  { value: 'autumn', label: 'Autumn: falling leaves' },
];

function LookField({ value, onChange }: { value: WorldConfig['look']; onChange: (look: WorldConfig['look']) => void }) {
  return (
    <Segmented
      label="Look"
      value={value}
      onChange={onChange}
      options={[
        { value: 'modern', label: 'Modern', title: 'Card with stats, legend and the busiest day marked' },
        { value: 'scenic', label: 'Scenic', title: 'Illustrated landscape' },
      ]}
    />
  );
}

function TimeZoneField({ value, zones, onChange }: { value: string; zones: string[]; onChange: (tz: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="tz" className="field__label">
        Time zone (IANA)
      </label>
      <input
        id="tz"
        className="input"
        list="tz-list"
        defaultValue={value}
        key={value}
        spellCheck={false}
        autoComplete="off"
        placeholder="e.g. Asia/Kathmandu"
        onBlur={(e) => {
          if (isValidTimeZone(e.target.value.trim())) onChange(e.target.value.trim());
          else e.target.value = value;
        }}
        onChange={(e) => {
          const tz = e.target.value.trim();
          if (zones.includes(tz)) onChange(tz);
        }}
      />
      <datalist id="tz-list">
        {zones.map((z) => (
          <option key={z} value={z} />
        ))}
      </datalist>
    </div>
  );
}
