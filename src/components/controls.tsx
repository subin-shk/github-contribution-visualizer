'use client';

import { useId, type ReactNode } from 'react';

export function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <fieldset className="section">
      <legend className="section__title">{title}</legend>
      {hint ? <p className="section__hint">{hint}</p> : null}
      <div className="section__body">{children}</div>
    </fieldset>
  );
}

export function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const id = useId();
  const shown = props.format ? props.format(props.value) : `${props.value}${props.unit ?? ''}`;
  const pct = ((props.value - props.min) / (props.max - props.min)) * 100;
  return (
    <div className="field">
      <div className="field__row">
        <label htmlFor={id} className="field__label">
          {props.label}
        </label>
        <output htmlFor={id} className="field__value">
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="slider"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        style={{ ['--pct' as string]: `${pct}%` }}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Toggle(props: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string }) {
  const id = useId();
  return (
    <div className="toggle">
      <input id={id} type="checkbox" role="switch" className="toggle__input" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <label htmlFor={id} className="toggle__label">
        <span className="toggle__track" aria-hidden="true">
          <span className="toggle__thumb" />
        </span>
        <span>
          {props.label}
          {props.description ? <span className="toggle__desc">{props.description}</span> : null}
        </span>
      </label>
    </div>
  );
}

export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: ReactNode; title?: string }>;
  onChange: (v: T) => void;
  hideLabel?: boolean;
  size?: 'sm' | 'md';
}) {
  const name = useId();
  return (
    <div className={`segmented segmented--${props.size ?? 'md'}`} role="radiogroup" aria-label={props.label}>
      {props.hideLabel ? null : (
        <span className="field__label" aria-hidden="true">
          {props.label}
        </span>
      )}
      <div className="segmented__options">
        {props.options.map((o) => (
          <label key={o.value} className="segmented__option" title={o.title}>
            <input type="radio" name={name} value={o.value} checked={props.value === o.value} onChange={() => props.onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function Select<T extends string | number>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {props.label}
      </label>
      <select
        id={id}
        className="select"
        value={String(props.value)}
        onChange={(e) => {
          const match = props.options.find((o) => String(o.value) === e.target.value);
          if (match) props.onChange(match.value);
        }}
      >
        {props.options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: `${String(h).padStart(2, '0')}:00` }));
