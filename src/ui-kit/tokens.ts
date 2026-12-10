// The theme tokens: every colour, size, type step and duration the kit uses, in this one file
// (docs/architecture.md, "The front end"). Nothing else in `src` may hold a colour or size literal;
// the lint rule in `eslint.tokens.js` enforces that. Components reach a token only through `v`.

/** How a value reads at a glance. Components take a tone, never a game concept. */
export const TONES = ['neutral', 'good', 'warn', 'bad', 'info'] as const;
export type Tone = (typeof TONES)[number];

export const tokens = {
  colour: {
    // Surfaces, darkest first. A dark theme keeps a projector's glare off the room.
    bg: '#0b1426',
    panel: '#14213d',
    raised: '#1d2d50',
    // Text. Each reads at 7:1 or better on every surface above (tokens.test.ts holds the numbers).
    text: '#f4f7ff',
    muted: '#b9c6e4',
    // Lines and focus. Non-text parts clear 3:1 on every surface.
    border: '#6f86b8',
    focus: '#ffffff',
    // Dark text for use on a filled tone.
    ink: '#0b1426',
    // The tones, bright enough to carry text on any surface and to carry ink on top.
    neutral: '#d6e0f5',
    good: '#6ee7a0',
    warn: '#ffd166',
    bad: '#ffa59b',
    info: '#7fd4ff',
    accent: '#ffe28a',
    // The chaos takeover: the full-screen takeover when something goes wrong. The veil all but covers the page, so
    // nothing behind it can be read through the card.
    chaos: '#e0102a',
    chaosInk: '#1a0004',
    chaosVeil: 'rgba(120, 0, 14, 1)',
    chaosPanel: 'rgba(10, 0, 4, 0.6)',
    // The hazard stripes are slightly see-through over the veil.
    chaosStripeLight: 'rgba(255, 209, 102, 0.55)',
    chaosStripeDark: 'rgba(26, 0, 4, 0.5)',
    chaosTrack: 'rgba(255, 255, 255, 0.12)',
    // A QR code needs dark modules on a light field whatever the theme.
    paper: '#ffffff',
    code: '#000000',
    // The stage's problem colours: a deep red that carries white words at 7:1, the dark wash the
    // stage turns when something is wrong, and the calm green pill's field.
    alarm: '#b0001e',
    alarmText: '#ffffff',
    alarmGlow: '#3a0710',
    alarmDeep: '#120610',
    calm: '#12402a',
  },
  // The mascot's own colours, for the drawing in Mascot.tsx and nothing else.
  mascot: {
    skin: '#f6c9a0',
    ear: '#f2b98c',
    earShade: '#e39a72',
    cheek: '#f59a9a',
    brow: '#8a4b22',
    dark: '#3a2414',
    pupil: '#1a1a2e',
    nose: '#ef9f78',
    mouth: '#5a0612',
    tongue: '#ff7a8a',
    green: '#1f8a4c',
    greenLight: '#2fae63',
    shoe: '#1b5e3b',
    hatRed: '#c8102e',
    sweat: '#8fd3ff',
  },
  font: {
    display: "'Space Grotesk', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  },
  weight: { normal: '400', medium: '500', bold: '700' },
  // The type scale, in rem so it follows the browser's size. The smallest step is already large.
  text: {
    sm: '1rem',
    md: '1.25rem',
    lg: '1.75rem',
    xl: '2.5rem',
    xxl: '4rem',
    display: '6rem',
    // The stage's type, in the stage canvas's rem (1rem is 1/67.5 of the screen's height, see
    // size.stageRoot). stageMin is the floor for every word on the stage the room reads: 1/30 of the
    // screen's height, 24px at 1280x720. On a screen 1.7 m tall (a sixth of the distance to a back
    // row 10 m away, the usual AV sizing) its capitals stand about 39 mm, some 13 arcminutes at 10 m,
    // well past the 5 that 20/20 eyesight resolves. Only the host's own controls go smaller.
    stageMin: '2.25rem',
    stageWish: '2.5rem',
    stageBody: '3rem',
    stageIcon: '3.5rem',
    stageHeadline: '6rem',
    // The open round's name: the card has the rest of the screen's middle to itself, so it steps down from the headline.
    stageTitle: '4.5rem',
    // A 4:3 screen's story column is narrower, so its headline steps down to keep to three lines.
    stageHeadlineNarrow: '5rem',
    stageHero: '11rem',
    stageHeroNarrow: '8.5rem',
    // "100%" is a character wider than "85%", so it steps down to stay inside the ring's arc.
    stageHeroWide: '8rem',
    stageHeroWideNarrow: '6rem',
  },
  leading: { tight: '1.1', normal: '1.4' },
  // Letter spacing for the stage's capitals, which read better a little apart from far away.
  tracking: { snug: '0.04em', wide: '0.08em' },
  space: {
    s1: '0.25rem',
    s2: '0.5rem',
    s3: '0.75rem',
    s4: '1rem',
    s5: '1.5rem',
    s6: '2rem',
    s7: '3rem',
  },
  radius: { sm: '0.375rem', md: '0.75rem', pill: '999px' },
  line: { hairline: '1px', thick: '3px', focus: '4px' },
  size: {
    touch: '3.5rem',
    touchLg: '5rem',
    meterBar: '1.25rem',
    gauge: '14rem',
    ticker: '4rem',
    toast: '30rem',
    badgeDot: '0.75rem',
    gallery: '22rem',
    galleryMax: '90rem',
    page: '100vh',
    // The phone's column: wide enough for two picks across, narrow enough to read on a tablet.
    phoneMax: '32rem',
    phoneButton: '12rem',
    // The stage is drawn on a 120 by 67.5 rem canvas: the root size follows the screen, so 1920x1080
    // gives the browser's 16px and 1280x720 or a 4:3 projector scale down from it. On a 4:3 screen the
    // canvas narrows to 90 rem and the layout's middle column gives up the width.
    stageRoot: 'min(calc(100vh / 67.5), calc(100vw / 90))',
    stageQr: '8rem',
    // The wishes need this much width in the stage's top bar, or they wrap onto a row of their own.
    stageWishes: '34rem',
    // The room the finale leaves at its foot's left for the sound pill in the corner, with its note open.
    stagePill: '30rem',
    // The lobby's code fills the screen's height: a phone reads a code from about ten times its width away.
    stageLobbyQr: 'min(60vh, 50vw)',
    // The chaos takeover is sized by the screen, not the stage's rem: the headline is at least 8%
    // of the viewport's height (12% on a wide screen), so it reads from the back of a room.
    takeoverHeadline: 'min(12vh, 9vw)',
    // The headline never grows past this share of its own column, so the longest word of a card's name
    // (nine capitals) fits on a line and a word is never broken.
    takeoverHeadlineFit: '14cqw',
    takeoverLine: 'min(6vh, 5vw)',
    takeoverMeta: 'min(3.4vh, 3vw)',
    takeoverStripe: '11vh',
    takeoverBox: '88vw',
    takeoverRing: '22vh',
    takeoverElf: '38vh',
    takeoverMini: '12vh',
    takeoverLamp: '11vh',
    takeoverBorder: '0.8vh',
    // The stage's big ring gauge: its width (and a 4:3 screen's), and the thickness of its arc.
    stageRing: '28rem',
    stageRingNarrow: '22rem',
    stageRingArc: '2.75rem',
    // The foot of the stage: a line of its own for the notices that sit in the screen's corners (the
    // offline notice, the sound pill, the effects switches), so none lies over a station's name.
    stageFoot: '3rem',
    /** The floor lane above the strip: room for a picture, a name tag and a hop. */
    stageFloor: '11vh',
    // What the story's tag, margins and detail take of its box, which the headline's size leaves free.
    stageStoryChrome: '8rem',
    stageRecover: '46rem',
    stageRecoverLabel: '11rem',
  },
  // A large decision card, drawn at the size the room reads it: a 1920x1080 stage at 10 m.
  plan: {
    width: '88rem',
    title: '4.75rem',
    subtitle: '2.125rem',
    mascot: '7.5rem',
    iconColumn: '6.875rem',
    icon: '5rem',
    action: '3.375rem',
    reason: '2.25rem',
    figure: '6.875rem',
    figureLabel: '2.5rem',
    approve: '3.25rem',
    decline: '2.5rem',
    badge: '1.75rem',
  },
  // Durations. Reduced motion sets all three to zero (see styles.ts).
  motion: {
    instant: '0ms',
    fast: '120ms',
    base: '240ms',
    slow: '600ms',
    ease: 'cubic-bezier(0.2, 0, 0, 1)',
    // The takeover's beats: the siren's turn, the hazard stripes' slide, the band slamming in, and the
    // mascot's stride (every limb runs on a multiple of it).
    siren: '1000ms',
    stripes: '600ms',
    slam: '350ms',
    stride: '160ms',
  },
  // The chaos takeover's alarm, shared by the stage and the phone: the hazard stripe's dark band, the
  // red wash behind it and the deep red at its edge. The stripe's light band is `colour.warn`.
  alarm: { red: '#e0102a', deep: '#3a0610', ink: '#1a0004' },
} as const;

type Tokens = typeof tokens;

/** `var(--np-group-key)` for each token, by the same names. */
export type TokenVars = { [G in keyof Tokens]: { [K in keyof Tokens[G]]: string } };

const varName = (group: string, key: string) => `--np-${group}-${key}`;

export const v = Object.fromEntries(
  Object.entries(tokens).map(([group, entries]) => [
    group,
    Object.fromEntries(Object.keys(entries).map((key) => [key, `var(${varName(group, key)})`])),
  ]),
) as TokenVars;

/** The `:root` rule that declares every token as a custom property. */
export function themeCss(): string {
  const lines = Object.entries(tokens).flatMap(([group, entries]) =>
    Object.entries(entries).map(([key, value]) => `${varName(group, key)}: ${value};`),
  );
  return `:root { ${lines.join(' ')} }`;
}

const TICKER_MS_PER_ITEM = 6000;

/** How long one pass of the ticker takes: a steady reading pace however many items it holds. */
export function tickerDuration(itemCount: number): string {
  return `${String(Math.max(1, itemCount) * TICKER_MS_PER_ITEM)}ms`;
}

/** Where a value sits between its bounds, 0 to 1, or null when there is no reading. */
export function fraction(value: number | null, min: number, max: number): number | null {
  if (value === null || !Number.isFinite(value) || !(max > min)) return null;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** WCAG relative luminance of a `#rrggbb` colour. */
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG contrast ratio of two `#rrggbb` colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
