import { fraction, type Tone } from './tokens';

// The dial is a 270 degree arc drawn on a circle in its own coordinate space (SVG user units, scaled
// by CSS). The numbers below are that geometry, not a screen size.
const CENTRE = 50;
const RADIUS = 42;
const STROKE = 10;
const SWEEP = 0.75;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const ARC = CIRCUMFERENCE * SWEEP;

/**
 * A dial for a quantity between two bounds. A `null` value is shown as "no reading", never as zero.
 */
export function Gauge({
  label,
  value,
  min = 0,
  max = 100,
  unit,
  tone = 'neutral',
  format = (n) => String(Math.round(n)),
}: {
  label: string;
  value: number | null;
  min?: number;
  max?: number;
  unit?: string;
  tone?: Tone;
  format?: (value: number) => string;
}) {
  const part = fraction(value, min, max);
  const text = value !== null && part !== null ? format(value) : '—';
  return (
    <div
      className="np-gauge"
      data-kit="gauge"
      data-tone={tone}
      data-state={part === null ? 'no-reading' : 'reading'}
      role="meter"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={part === null ? undefined : (value ?? undefined)}
      aria-valuetext={
        part === null ? 'no reading' : `${text}${unit !== undefined ? ` ${unit}` : ''}`
      }
    >
      <div className="np-gauge__dial">
        <svg
          className="np-gauge__svg"
          viewBox={`0 0 ${String(2 * CENTRE)} ${String(2 * CENTRE)}`}
          aria-hidden="true"
        >
          <circle
            className="np-gauge__track"
            cx={CENTRE}
            cy={CENTRE}
            r={RADIUS}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${String(ARC)} ${String(CIRCUMFERENCE)}`}
          />
          {part !== null ? (
            <circle
              className="np-gauge__arc"
              cx={CENTRE}
              cy={CENTRE}
              r={RADIUS}
              strokeWidth={STROKE}
              strokeDasharray={`${String(ARC * part)} ${String(CIRCUMFERENCE)}`}
            />
          ) : null}
        </svg>
        <div className="np-gauge__read" aria-hidden="true">
          <span className="np-gauge__value">{text}</span>
          {unit !== undefined ? <span className="np-gauge__unit">{unit}</span> : null}
        </div>
      </div>
      <div className="np-gauge__label">{label}</div>
    </div>
  );
}
