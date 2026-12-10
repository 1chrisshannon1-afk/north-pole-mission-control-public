import { v } from './tokens';

/** How the mascot is drawn: in a panic (large, with its own limbs) or as a small one that just hops. */
export type MascotVariant = 'panic' | 'mini';

const c = v.mascot;
const ALARM = v.colour.chaos;
const TEXT = v.colour.text;
const TRIM = v.colour.warn;

/**
 * A mascot in a panic, a pointy-hatted little helper drawn here as inline SVG. With `running` its legs, arms, head and hat each move
 * on their own beat (CSS only; the system's reduced-motion setting stops them), and sweat flies off.
 * Without it the same figure stands still. The `mini` variant is a small, plain one for a crowd.
 * It takes no game type: a label and two switches, so any screen can use it.
 */
export function Mascot({
  variant = 'panic',
  running = false,
  label,
}: {
  variant?: MascotVariant;
  running?: boolean;
  /** What a screen reader hears. Left out, the drawing is decoration and is hidden from it. */
  label?: string;
}) {
  const a11y =
    label === undefined
      ? ({ 'aria-hidden': true } as const)
      : ({ role: 'img', 'aria-label': label } as const);
  return (
    <svg
      className={`np-mascot np-mascot--${variant}${running ? ' np-mascot--running' : ''}`}
      data-kit="mascot"
      data-variant={variant}
      viewBox="0 0 240 320"
      {...a11y}
    >
      {variant === 'mini' ? <MiniElf /> : <PanicElf />}
    </svg>
  );
}

function MiniElf() {
  return (
    <g className="np-mascot__hop">
      <rect x="94" y="240" width="20" height="52" rx="8" fill={ALARM} />
      <rect x="126" y="240" width="20" height="52" rx="8" fill={ALARM} />
      <path d="M118 288v14H74q-16 0-14-14z M122 288v14h44q16 0 14-14z" fill={c.shoe} />
      <path
        d="M90 190Q60 160 50 126M150 190Q180 160 190 126"
        stroke={c.green}
        strokeWidth="22"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="48" cy="118" r="14" fill={c.skin} />
      <circle cx="192" cy="118" r="14" fill={c.skin} />
      <path d="M84 178Q120 168 156 178L178 250Q120 262 62 250Z" fill={c.green} />
      <path d="M70 122L16 96Q28 130 72 148Z M170 122L224 96Q212 130 168 148Z" fill={c.ear} />
      <circle cx="120" cy="128" r="54" fill={c.skin} />
      <ellipse cx="100" cy="122" rx="15" ry="19" fill={TEXT} stroke={c.dark} strokeWidth="4" />
      <ellipse cx="140" cy="122" rx="15" ry="19" fill={TEXT} stroke={c.dark} strokeWidth="4" />
      <circle cx="100" cy="124" r="6" fill={c.pupil} />
      <circle cx="140" cy="124" r="6" fill={c.pupil} />
      <ellipse cx="120" cy="164" rx="13" ry="13" fill={c.mouth} />
      <path d="M66 84C76 32 130 6 204 22C170 34 168 58 174 84Z" fill={c.hatRed} />
      <rect x="58" y="74" width="124" height="20" rx="10" fill={TEXT} />
      <circle cx="206" cy="22" r="15" fill={TEXT} />
    </g>
  );
}

function PanicElf() {
  return (
    <g className="np-mascot__bob">
      <g className="np-mascot__leg np-mascot__leg--left">
        <rect x="94" y="240" width="20" height="52" rx="8" fill={ALARM} />
        <path d="M94 254h20M94 270h20M94 286h20" stroke={TEXT} strokeWidth="6" />
        <path d="M118 288v14H74q-16 0-14-14q2 4 10 2z" fill={c.shoe} />
      </g>
      <g className="np-mascot__leg np-mascot__leg--right">
        <rect x="126" y="240" width="20" height="52" rx="8" fill={ALARM} />
        <path d="M126 254h20M126 270h20M126 286h20" stroke={TEXT} strokeWidth="6" />
        <path d="M122 288v14h44q16 0 14-14q-2 4-10 2z" fill={c.shoe} />
      </g>
      <g className="np-mascot__arm np-mascot__arm--left">
        <path
          d="M90 190Q60 160 50 126"
          stroke={c.green}
          strokeWidth="20"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="48" cy="118" r="13" fill={c.skin} />
        <path
          d="M40 108l-6-10M48 105v-12M56 108l6-10"
          stroke={c.skin}
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <g className="np-mascot__arm np-mascot__arm--right">
        <path
          d="M150 190Q180 160 190 126"
          stroke={c.green}
          strokeWidth="20"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="192" cy="118" r="13" fill={c.skin} />
        <path
          d="M184 108l-6-10M192 105v-12M200 108l6-10"
          stroke={c.skin}
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <path d="M84 178Q120 168 156 178L178 250Q120 262 62 250Z" fill={c.green} />
      <path
        d="M62 250l12 10 12-8 12 10 12-8 10 8 10-8 12 8 12-10 12 8 12-10"
        stroke={TRIM}
        strokeWidth="5"
        fill="none"
        strokeLinejoin="round"
      />
      <rect x="70" y="222" width="100" height="14" fill={c.dark} />
      <rect
        x="108"
        y="219"
        width="24"
        height="20"
        rx="3"
        fill="none"
        stroke={TRIM}
        strokeWidth="5"
      />
      <path d="M90 176L120 200L150 176Q120 186 90 176Z" fill={ALARM} />
      <g className="np-mascot__head">
        <path d="M70 122L16 96Q28 130 72 148Z" fill={c.ear} />
        <path d="M62 126L32 108Q40 128 64 138Z" fill={c.earShade} />
        <path d="M170 122L224 96Q212 130 168 148Z" fill={c.ear} />
        <path d="M178 126L208 108Q200 128 176 138Z" fill={c.earShade} />
        <circle cx="120" cy="128" r="54" fill={c.skin} />
        <circle cx="86" cy="150" r="9" fill={c.cheek} opacity=".6" />
        <circle cx="154" cy="150" r="9" fill={c.cheek} opacity=".6" />
        <path
          d="M84 98Q98 86 112 96M128 96Q142 86 156 98"
          stroke={c.brow}
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse cx="100" cy="122" rx="15" ry="19" fill={TEXT} stroke={c.dark} strokeWidth="3" />
        <circle cx="100" cy="124" r="5" fill={c.pupil} />
        <ellipse cx="140" cy="122" rx="15" ry="19" fill={TEXT} stroke={c.dark} strokeWidth="3" />
        <circle cx="140" cy="124" r="5" fill={c.pupil} />
        <circle cx="120" cy="144" r="6" fill={c.nose} />
        <ellipse cx="120" cy="164" rx="13" ry="13" fill={c.mouth} />
        <path d="M110 170q10-7 20 0q-10 7-20 0z" fill={c.tongue} />
        <g className="np-mascot__hat">
          <path d="M66 84C76 32 130 6 204 22C170 34 168 58 174 84Z" fill={c.green} />
          <path
            d="M96 80C108 44 140 24 180 22"
            stroke={c.greenLight}
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <rect x="58" y="74" width="124" height="20" rx="10" fill={TEXT} />
          <circle cx="206" cy="22" r="14" fill={TEXT} />
        </g>
        <g fill={c.sweat} stroke={TEXT} strokeWidth="2">
          <path className="np-mascot__drop np-mascot__drop--a" d="M58 92q8 12 0 18q-8-6 0-18z" />
          <path className="np-mascot__drop np-mascot__drop--b" d="M182 92q8 12 0 18q-8-6 0-18z" />
          <path className="np-mascot__drop np-mascot__drop--c" d="M66 118q8 12 0 18q-8-6 0-18z" />
        </g>
      </g>
    </g>
  );
}
