import { cssVars } from './cssVars';
import { fraction, type Tone } from './tokens';

/**
 * A horizontal bar for a quantity between two bounds. A `null` value is shown as "no reading", never
 * as zero.
 */
export function Meter({
  label,
  value,
  min = 0,
  max = 100,
  tone = 'neutral',
  format = (n) => String(Math.round(n)),
}: {
  label: string;
  value: number | null;
  min?: number;
  max?: number;
  tone?: Tone;
  format?: (value: number) => string;
}) {
  const part = fraction(value, min, max);
  const text = value !== null && part !== null ? format(value) : '—';
  return (
    <div
      className="np-meter"
      data-kit="meter"
      data-tone={tone}
      data-state={part === null ? 'no-reading' : 'reading'}
      role="meter"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={part === null ? undefined : (value ?? undefined)}
      aria-valuetext={part === null ? 'no reading' : text}
    >
      <div className="np-meter__head">
        <span>{label}</span>
        <span className="np-meter__value">{text}</span>
      </div>
      <div className="np-meter__track">
        <div className="np-meter__fill" style={cssVars({ '--np-fill': part ?? 0 })} />
      </div>
    </div>
  );
}
