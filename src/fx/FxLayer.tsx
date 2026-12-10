import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameEvent } from '../contracts';
import { draw, type Canvas2D, type Palette } from './draw';
import { createFx, limitsFor, MAX_STEP_MS, type Fx, type Takeover } from './model';
import type { WalkerScene } from './walkers';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

/** Where the events come from. The layer is given nothing else about the game. */
export type Subscribe = (listener: (event: GameEvent) => void) => () => void;

/**
 * The room's own wishes and where the stations are, read once a frame; null when the strip is not on
 * screen. The page builds it; the layer knows no game content. Leave it out and no walkers are shown.
 */
export type ReadWalkers = () => WalkerScene | null;

/** What the takeover says: the disaster's name, what happened, and who played it (null for no one). */
export interface TakeoverText {
  headline: string;
  line: string;
  by: string | null;
}

/**
 * Turns a disaster and the phone that played it into words. The layer knows no game content, so the
 * page hands this in; without it the takeover shows the disaster's id and no line.
 */
export type DescribeTakeover = (disaster: string, by: string | null) => TakeoverText;

/** Draws the little helper for the takeover. The layer may not import the kit, so the page does. */
export type RenderMascot = (variant: 'panic' | 'mini', running: boolean) => ReactNode;

const describeByDefault: DescribeTakeover = (disaster, by) => ({
  headline: disaster,
  line: '',
  by,
});

/**
 * The little ones that scatter across the screen: where each starts and ends, as percentages of its
 * own size, which side it faces, and how far into the takeover it sets off (a share of its length).
 */
const SCATTER = [
  { side: 'r', x0: '630%', y0: '52%', x1: '1540%', y1: '23%', at: '0' },
  { side: 'l', x0: '585%', y0: '58%', x1: '-154%', y1: '35%', at: '0.033' },
  { side: 'r', x0: '770%', y0: '496%', x1: '1577%', y1: '519%', at: '0.017' },
  { side: 'l', x0: '692%', y0: '502%', x1: '-169%', y1: '508%', at: '0.067' },
  { side: 'r', x0: '1000%', y0: '46%', x1: '1577%', y1: '-104%', at: '0.117' },
  { side: 'l', x0: '385%', y0: '508%', x1: '-154%', y1: '635%', at: '0.1' },
  { side: 'r', x0: '1154%', y0: '508%', x1: '1577%', y1: '438%', at: '0.15' },
] as const;

/** The palette as the page names it: CSS colours or `var(--…)` references, resolved when drawn. */
export type PaletteSource = Palette;

/** Turn a CSS colour, or a `var(--…)` reference to one, into what a canvas can use. */
function resolveColour(probe: HTMLElement, value: string): string {
  probe.style.color = '';
  probe.style.color = value;
  const resolved = getComputedStyle(probe).color;
  return resolved === '' ? value : resolved;
}

function resolvePalette(probe: HTMLElement, source: PaletteSource): Palette {
  return {
    snow: resolveColour(probe, source.snow),
    flash: resolveColour(probe, source.flash),
    tag: resolveColour(probe, source.tag),
    tagText: resolveColour(probe, source.tagText),
    confetti: source.confetti.map((c) => resolveColour(probe, c)),
  };
}

/** The canvas's 2D context, or null where the browser cannot give one. */
function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

// The controls sit over the page's bottom-right corner. They use the theme's custom properties by
// name because this module may not import the kit.
const css = `
.np-fx__canvas { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 20; }
/* The stage is a stacking context of its own, so a dialog in it cannot rise above this canvas: while one is
   open the snow and confetti rest, and the dialog is never drawn over. (The takeover is its own layer.) */
body:has([role='dialog']) .np-fx__canvas { visibility: hidden; }
.np-fx__controls { position: fixed; right: var(--np-space-s3); bottom: var(--np-space-s3); z-index: 21;
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--np-space-s2); }
.np-fx__button { font: inherit; font-size: var(--np-text-sm); color: var(--np-colour-text);
  background: var(--np-colour-panel); border: var(--np-line-hairline) solid var(--np-colour-border);
  border-radius: var(--np-radius-pill); padding: var(--np-space-s1) var(--np-space-s3); cursor: pointer; }
.np-fx__button[aria-pressed='true'] { border-color: var(--np-colour-accent); color: var(--np-colour-accent); }
.np-fx__button:focus-visible { outline: var(--np-line-focus) solid var(--np-colour-focus); }
.np-fx__note { font-size: var(--np-text-sm); color: var(--np-colour-muted); background: var(--np-colour-panel);
  border-radius: var(--np-radius-sm); padding: var(--np-space-s1) var(--np-space-s3); }

.np-fx__frame { overflow: clip; }
/* The shake transforms the world, and a transformed element is the box that fixed children fill. The stage's
   screens are all fixed, so with no height of its own the world shrank to a sliver while it shook and the stage
   vanished behind the takeover. Giving it the viewport keeps the stage its full size throughout. */
.np-fx__world { position: fixed; inset: 0; }
.np-fx__takeover { position: fixed; inset: 0; z-index: 22; pointer-events: none; overflow: hidden;
  display: grid; place-items: center; background: var(--np-colour-chaosVeil); color: var(--np-colour-text);
  font-family: var(--np-font-display); }
.np-fx__stripe { position: absolute; left: 0; right: 0; height: var(--np-size-takeoverStripe);
  background: repeating-linear-gradient(-45deg, var(--np-colour-chaosStripeLight) 0 calc(var(--np-size-takeoverStripe) / 2),
    var(--np-colour-chaosStripeDark) calc(var(--np-size-takeoverStripe) / 2) var(--np-size-takeoverStripe));
  background-size: calc(var(--np-size-takeoverStripe) * 1.4142) var(--np-size-takeoverStripe); }
.np-fx__stripe--top { top: 0; }
.np-fx__stripe--bottom { bottom: 0; }
.np-fx__lamp { position: absolute; top: calc(var(--np-size-takeoverStripe) * 1.25); font-size: var(--np-size-takeoverLamp); line-height: 1; }
.np-fx__lamp--left { left: var(--np-space-s7); }
.np-fx__lamp--right { right: var(--np-space-s7); }
.np-fx__box { position: relative; width: var(--np-size-takeoverBox); display: flex; align-items: center;
  justify-content: center; gap: var(--np-space-s6); padding: var(--np-space-s6) var(--np-space-s7);
  background: var(--np-colour-chaosPanel); border: var(--np-size-takeoverBorder) solid var(--np-colour-warn);
  border-radius: var(--np-radius-md); }
.np-fx__figure { flex: none; width: var(--np-size-takeoverElf); }
.np-fx__text { flex: 1 1 auto; min-width: 0; container-type: inline-size; }
.np-fx__kicker { margin: 0; font-size: var(--np-size-takeoverMeta); font-weight: var(--np-weight-bold);
  letter-spacing: var(--np-space-s2); color: var(--np-colour-warn); }
.np-fx__headline { margin: 0; font-size: min(var(--np-size-takeoverHeadline), var(--np-size-takeoverHeadlineFit));
  font-weight: var(--np-weight-bold); line-height: 1; text-transform: uppercase; overflow-wrap: normal; word-break: normal; }
.np-fx__line { margin: var(--np-space-s3) 0 0; font-size: var(--np-size-takeoverLine); font-weight: var(--np-weight-bold);
  line-height: var(--np-leading-tight); }
.np-fx__by { margin: var(--np-space-s5) 0 0; font-size: var(--np-size-takeoverMeta); width: fit-content;
  padding: var(--np-space-s2) var(--np-space-s5); border-radius: var(--np-radius-pill); background: var(--np-colour-chaosTrack); }
.np-fx__by b { color: var(--np-colour-warn); }
.np-fx__ring { position: relative; flex: none; width: var(--np-size-takeoverRing); height: var(--np-size-takeoverRing); }
.np-fx__ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
.np-fx__count { position: absolute; inset: 0; display: grid; place-content: center;
  font-size: calc(var(--np-size-takeoverRing) * 0.58); font-weight: var(--np-weight-bold); color: var(--np-colour-warn); }
.np-fx__mini { position: absolute; left: 0; top: 0; width: var(--np-size-takeoverMini); opacity: 0; }
.np-fx__mini--left svg { transform: scaleX(-1); }
@media (max-aspect-ratio: 3/2) { .np-fx__figure { display: none; } }

/* Moving: the band slams in, the stripes slide, the siren turns, the ring drains, the little ones
   scatter and the screen tilts and shakes. Still: none of it, and the takeover reads the same. */
.np-fx__takeover[data-motion='true'] { animation: np-fx-in var(--np-motion-slam) ease-out both; }
.np-fx__takeover[data-motion='true'] .np-fx__stripe { animation: np-fx-slide var(--np-motion-stripes) linear infinite; }
.np-fx__takeover[data-motion='true'] .np-fx__stripe--bottom { animation-direction: reverse; }
.np-fx__takeover[data-motion='true'] .np-fx__lamp { animation: np-fx-siren var(--np-motion-siren) linear infinite; }
.np-fx__takeover[data-motion='true'] .np-fx__box { animation: np-fx-slam var(--np-motion-slam) cubic-bezier(0.2, 1.4, 0.4, 1) both; }
.np-fx__takeover[data-motion='true'] .np-fx__headline { animation: np-fx-headline var(--np-motion-slam) var(--np-motion-slam) cubic-bezier(0.2, 1.6, 0.4, 1) both; }
.np-fx__ring-run { stroke-dasharray: 1005; }
.np-fx__takeover[data-motion='true'] .np-fx__ring-run { animation: np-fx-drain var(--np-takeover-ms) linear both; }
.np-fx__takeover[data-motion='true'] .np-fx__mini { animation: np-fx-scatter calc(var(--np-takeover-ms) * 0.9)
  calc(var(--np-takeover-ms) * var(--np-at)) cubic-bezier(0.3, 0.1, 0.6, 1) both; }
.np-fx__world[data-tilt='true'] { animation: np-fx-tilt var(--np-takeover-ms) ease-out both; }
@keyframes np-fx-in { from { opacity: 0; } }
@keyframes np-fx-slide { to { background-position: calc(var(--np-size-takeoverStripe) * 1.4142) 0; } }
@keyframes np-fx-siren { 50% { filter: brightness(2) drop-shadow(0 0 var(--np-space-s6) var(--np-colour-chaos)); } }
@keyframes np-fx-slam { from { transform: scale(0.6); opacity: 0; } }
@keyframes np-fx-headline { from { transform: scale(1.4); opacity: 0; } }
@keyframes np-fx-drain { to { stroke-dashoffset: 1005; } }
@keyframes np-fx-scatter {
  0% { opacity: 0; transform: translate(var(--np-x0), var(--np-y0)) scale(0.4); }
  10% { opacity: 1; transform: translate(var(--np-x0), var(--np-y0)) scale(1); }
  100% { opacity: 1; transform: translate(var(--np-x1), var(--np-y1)) scale(1); }
}
@keyframes np-fx-tilt {
  0% { transform: none; }
  4% { transform: scale(1.05) rotate(-2.5deg) translate(-1%, 0.7%); }
  8% { transform: scale(1.05) rotate(2deg) translate(0.8%, -0.9%); }
  12% { transform: scale(1.05) rotate(-1.6deg) translate(-0.6%, 0.5%); }
  16% { transform: scale(1.05) rotate(1.4deg) translate(0.5%, -0.4%); }
  22% { transform: scale(1.05) rotate(-1deg) translate(-0.4%, 0.3%); }
  30% { transform: scale(1.05) rotate(0.8deg); }
  45% { transform: scale(1.04) rotate(-1deg); }
  60% { transform: scale(1.03) rotate(0.8deg); }
  80% { transform: scale(1.01) rotate(-0.3deg); }
  100% { transform: none; }
}
`;

/**
 * Wraps the stage in its effects: snow, confetti, the room's own wishes walking the workshop, and a flash and
 * shake on disaster. It listens to `subscribe` for events and draws on a canvas laid over the page;
 * the game is never read and never changed. The viewer can turn effects off or ask for low power,
 * and the system's reduced-motion preference is followed. Where the browser cannot draw, it says so.
 */
export function FxLayer({
  subscribe,
  palette,
  describeTakeover = describeByDefault,
  mascot,
  walkers,
  children,
}: {
  subscribe: Subscribe;
  palette: PaletteSource;
  describeTakeover?: DescribeTakeover;
  mascot?: RenderMascot;
  walkers?: ReadWalkers;
  children?: ReactNode;
}) {
  const [effects, setEffects] = useState(true);
  const [lowPower, setLowPower] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches,
  );
  const [canDraw, setCanDraw] = useState(true);
  const [fx] = useState<Fx>(() => createFx({ settings: { effects, lowPower, reducedMotion } }));
  const [takeover, setTakeover] = useState<Takeover | null>(null);
  const [seconds, setSeconds] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shakeRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef(palette);
  const walkersRef = useRef(walkers);
  useEffect(() => {
    walkersRef.current = walkers;
  }, [walkers]);
  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(REDUCED_QUERY);
    const onChange = () => {
      setReducedMotion(query.matches);
    };
    query.addEventListener('change', onChange);
    return () => {
      query.removeEventListener('change', onChange);
    };
  }, []);

  useEffect(() => {
    fx.configure({ effects, lowPower, reducedMotion });
  }, [fx, effects, lowPower, reducedMotion]);

  useEffect(() => {
    return subscribe((event) => {
      fx.handle(event);
    });
  }, [fx, subscribe]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return undefined;
    const ctx = context2d(canvas);
    // Without a canvas nothing is drawn, but the loop still runs: the takeover is not drawn on it.
    setCanDraw(ctx !== null);
    const drawing: Canvas2D | null = ctx;
    const probe = document.createElement('span');
    canvas.parentElement?.append(probe);
    probe.hidden = true;
    let colours = resolvePalette(probe, paletteRef.current);
    let source = paletteRef.current;
    let last = performance.now();
    let frame = 0;
    let shownId = 0;
    let shownSeconds = 0;
    const loop = (now: number) => {
      const dt = Math.min(now - last, MAX_STEP_MS);
      last = now;
      if (source !== paletteRef.current) {
        source = paletteRef.current;
        colours = resolvePalette(probe, source);
      }
      // One pixel per CSS pixel, on purpose: the frame stays cheap on a projector's big screen.
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      fx.setScene(walkersRef.current?.() ?? null);
      fx.tick(dt);
      const view = fx.view();
      if (drawing !== null) draw(drawing, view, colours, width, height);
      // React hears of the takeover only when it changes or its count ticks over, not every frame.
      const now2 = view.takeover;
      const id = now2?.id ?? 0;
      if (id !== shownId) {
        shownId = id;
        setTakeover(now2 === null ? null : { ...now2 });
      }
      const left = now2 === null ? 0 : Math.ceil(now2.leftMs / 1000);
      if (left !== shownSeconds) {
        shownSeconds = left;
        setSeconds(left);
      }
      const target = shakeRef.current;
      if (target !== null) {
        const moved = view.shake.x !== 0 || view.shake.y !== 0;
        target.style.transform = moved
          ? `translate(${String(view.shake.x * height)}px, ${String(view.shake.y * height)}px)`
          : '';
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      probe.remove();
    };
  }, [fx]);

  // Reduced motion and Low power keep the takeover and take its movement away.
  const motion = limitsFor({ effects, lowPower, reducedMotion }).takeoverMotion;
  const takeoverStyle = {
    '--np-takeover-ms': `${String(takeover?.totalMs ?? 0)}ms`,
  } as CSSProperties;
  const note = !canDraw
    ? 'This browser cannot draw the effects.'
    : !effects
      ? 'Effects are off.'
      : reducedMotion
        ? 'Reduced motion: effects are held back.'
        : null;

  return (
    <>
      <style>{css}</style>
      <div className="np-fx__frame">
        <div
          ref={shakeRef}
          className="np-fx__world"
          data-tilt={takeover !== null && motion}
          style={takeoverStyle}
        >
          {children}
        </div>
      </div>
      <canvas ref={canvasRef} className="np-fx__canvas" aria-hidden="true" />
      {takeover !== null && (
        <TakeoverView
          key={takeover.id}
          words={describeTakeover(takeover.disaster, takeover.by)}
          seconds={seconds}
          motion={motion}
          style={takeoverStyle}
          mascot={mascot}
        />
      )}
      <div className="np-fx__controls">
        {note !== null && (
          <span className="np-fx__note" role="status">
            {note}
          </span>
        )}
        <button
          type="button"
          className="np-fx__button"
          aria-pressed={effects}
          onClick={() => {
            setEffects(!effects);
          }}
        >
          Effects {effects ? 'on' : 'off'}
        </button>
        <button
          type="button"
          className="np-fx__button"
          aria-pressed={lowPower}
          onClick={() => {
            setLowPower(!lowPower);
          }}
        >
          Low power {lowPower ? 'on' : 'off'}
        </button>
      </div>
    </>
  );
}

/**
 * The takeover: a red veil over the whole screen with the disaster's name, what happened and who
 * played it, in type big enough to read from the back of a room. Mission Control shows through it.
 * It is told what to say and draws no game content of its own.
 */
function TakeoverView({
  words,
  seconds,
  motion,
  style,
  mascot,
}: {
  words: TakeoverText;
  seconds: number;
  motion: boolean;
  style: CSSProperties;
  mascot: RenderMascot | undefined;
}) {
  return (
    <div
      className="np-fx__takeover"
      data-fx="takeover"
      data-motion={motion}
      role="alert"
      style={style}
    >
      <div className="np-fx__stripe np-fx__stripe--top" aria-hidden="true" />
      <div className="np-fx__stripe np-fx__stripe--bottom" aria-hidden="true" />
      <span className="np-fx__lamp np-fx__lamp--left" aria-hidden="true">
        🚨
      </span>
      <span className="np-fx__lamp np-fx__lamp--right" aria-hidden="true">
        🚨
      </span>
      <div className="np-fx__box">
        {mascot !== undefined && <div className="np-fx__figure">{mascot('panic', motion)}</div>}
        <div className="np-fx__text">
          <p className="np-fx__kicker">⚠ CHAOS ALERT</p>
          <p className="np-fx__headline" data-fx="headline">
            {words.headline}
          </p>
          {words.line !== '' && (
            <p className="np-fx__line" data-fx="line">
              {words.line}
            </p>
          )}
          {words.by !== null && (
            <p className="np-fx__by" data-fx="by">
              📱 played by <b>{words.by}</b>
            </p>
          )}
        </div>
        <div className="np-fx__ring" aria-hidden="true">
          {motion && (
            <svg viewBox="0 0 340 340">
              <circle
                cx="170"
                cy="170"
                r="160"
                fill="none"
                stroke="var(--np-colour-chaosTrack)"
                strokeWidth="18"
              />
              <circle
                className="np-fx__ring-run"
                cx="170"
                cy="170"
                r="160"
                fill="none"
                stroke="var(--np-colour-warn)"
                strokeWidth="18"
              />
            </svg>
          )}
          <span className="np-fx__count">{seconds}</span>
        </div>
      </div>
      {motion &&
        mascot !== undefined &&
        SCATTER.map((one, i) => (
          <div
            key={i}
            className={`np-fx__mini np-fx__mini--${one.side === 'l' ? 'left' : 'right'}`}
            aria-hidden="true"
            style={
              {
                '--np-x0': one.x0,
                '--np-y0': one.y0,
                '--np-x1': one.x1,
                '--np-y1': one.y1,
                '--np-at': one.at,
              } as CSSProperties
            }
          >
            {mascot('mini', true)}
          </div>
        ))}
    </div>
  );
}
