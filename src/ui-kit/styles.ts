import { themeCss, v } from './tokens';

// The kit's stylesheet. It names tokens and nothing else: no colour or size literal appears here,
// and the lint rule in `eslint.tokens.js` keeps it so. Reduced motion is honoured at the end: every
// duration becomes zero and the one looping animation (the ticker) stops.

const { colour, font, weight, text, leading, space, radius, line, size, motion } = v;

const base = `
.np-root { background: ${colour.bg}; color: ${colour.text}; font-family: ${font.display};
  font-size: ${text.md}; line-height: ${leading.normal}; min-height: ${size.page}; padding: ${space.s5}; }
.np-root *, .np-root *::before, .np-root *::after { box-sizing: border-box; }
.np-root :focus-visible { outline: ${line.focus} solid ${colour.focus}; outline-offset: ${line.thick}; }

[data-tone] { --np-tone: ${colour.neutral}; }
[data-tone='neutral'] { --np-tone: ${colour.neutral}; }
[data-tone='good'] { --np-tone: ${colour.good}; }
[data-tone='warn'] { --np-tone: ${colour.warn}; }
[data-tone='bad'] { --np-tone: ${colour.bad}; }
[data-tone='info'] { --np-tone: ${colour.info}; }
`;

const panel = `
.np-panel { background: ${colour.panel}; border: ${line.hairline} solid ${colour.border};
  border-top: ${line.thick} solid var(--np-tone); border-radius: ${radius.md}; padding: ${space.s5}; }
.np-panel__head { display: flex; align-items: baseline; justify-content: space-between;
  gap: ${space.s4}; margin-bottom: ${space.s4}; }
.np-panel__title { margin: 0; font-size: ${text.lg}; font-weight: ${weight.bold}; line-height: ${leading.tight}; }
`;

const card = `
.np-card { background: ${colour.raised}; border: ${line.hairline} solid ${colour.border};
  border-left: ${space.s2} solid var(--np-tone); border-radius: ${radius.md}; padding: ${space.s4} ${space.s5};
  display: grid; gap: ${space.s2}; transition: border-color ${motion.base} ${motion.ease}; }
.np-card[data-selected='true'] { border-color: ${colour.accent}; outline: ${line.thick} solid ${colour.accent}; }
.np-card__head { display: flex; align-items: center; justify-content: space-between; gap: ${space.s3}; }
.np-card__title { margin: 0; font-size: ${text.lg}; font-weight: ${weight.bold}; line-height: ${leading.tight}; }
.np-card__foot { color: ${colour.muted}; font-size: ${text.sm}; }
`;

const badge = `
.np-badge { display: inline-flex; align-items: center; gap: ${space.s2}; padding: ${space.s1} ${space.s3};
  border-radius: ${radius.pill}; font-size: ${text.sm}; font-weight: ${weight.bold}; line-height: ${leading.tight};
  border: ${line.thick} solid var(--np-tone); color: var(--np-tone); background: transparent; }
.np-badge[data-solid='true'] { background: var(--np-tone); color: ${colour.ink}; }
.np-badge::before { content: ''; width: ${size.badgeDot}; height: ${size.badgeDot}; border-radius: ${radius.pill};
  background: currentcolor; }
`;

const button = `
.np-button { font: inherit; font-weight: ${weight.bold}; min-height: ${size.touch}; padding: ${space.s3} ${space.s5};
  border-radius: ${radius.md}; border: ${line.thick} solid ${colour.accent}; background: ${colour.accent};
  color: ${colour.ink}; cursor: pointer;
  transition: background-color ${motion.fast} ${motion.ease}, transform ${motion.fast} ${motion.ease}; }
.np-button[data-variant='secondary'] { background: transparent; color: ${colour.accent}; }
.np-button[data-variant='danger'] { background: ${colour.bad}; border-color: ${colour.bad}; }
.np-button[data-variant='quiet'] { background: transparent; border-color: ${colour.border}; color: ${colour.text}; }
.np-button[data-size='lg'] { min-height: ${size.touchLg}; font-size: ${text.lg}; padding: ${space.s4} ${space.s6}; }
.np-button:hover:not(:disabled) { background: ${colour.text}; border-color: ${colour.text}; color: ${colour.ink}; }
.np-button:active:not(:disabled) { transform: translateY(${line.hairline}); }
.np-button:disabled { cursor: not-allowed; background: ${colour.panel}; border-color: ${colour.border};
  border-style: dashed; color: ${colour.muted}; }
.np-button[data-busy='true'] { animation: np-pulse ${motion.slow} ease-in-out infinite alternate; cursor: progress; }
@keyframes np-pulse { from { opacity: 1; } to { opacity: 0.6; } }
`;

const meter = `
.np-meter { display: grid; gap: ${space.s2}; }
.np-meter__head { display: flex; justify-content: space-between; gap: ${space.s4}; font-size: ${text.md}; }
.np-meter__value { font-family: ${font.mono}; font-weight: ${weight.bold}; color: var(--np-tone); }
.np-meter__track { height: ${size.meterBar}; background: ${colour.panel}; border: ${line.hairline} solid ${colour.border};
  border-radius: ${radius.pill}; overflow: hidden; }
.np-meter__fill { height: 100%; width: calc(var(--np-fill, 0) * 100%); background: var(--np-tone);
  transition: width ${motion.slow} ${motion.ease}; }
.np-meter[data-state='no-reading'] .np-meter__track { border-style: dashed; }
`;

const gauge = `
.np-gauge { display: inline-grid; justify-items: center; gap: ${space.s2}; width: ${size.gauge}; }
.np-gauge__dial { position: relative; width: 100%; aspect-ratio: 1; }
.np-gauge__svg { width: 100%; height: 100%; transform: rotate(135deg); }
.np-gauge__track { fill: none; stroke: ${colour.panel}; }
.np-gauge__arc { fill: none; stroke: var(--np-tone); stroke-linecap: round; transition: stroke-dasharray ${motion.slow} ${motion.ease}; }
.np-gauge__read { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; }
.np-gauge__value { font-family: ${font.mono}; font-weight: ${weight.bold}; font-size: ${text.xl}; line-height: ${leading.tight}; color: var(--np-tone); }
.np-gauge__unit { font-size: ${text.sm}; color: ${colour.muted}; }
.np-gauge__label { font-size: ${text.md}; font-weight: ${weight.medium}; text-align: center; }
`;

const ticker = `
.np-ticker { display: flex; align-items: center; height: ${size.ticker}; overflow: hidden;
  background: ${colour.panel}; border: ${line.hairline} solid ${colour.border}; border-radius: ${radius.md}; }
.np-ticker__lane { display: flex; flex: none; min-width: 100%; align-items: center; margin: 0; padding: 0; list-style: none; }
.np-ticker__lane[data-scroll='true'] { animation: np-ticker var(--np-ticker-duration) linear infinite; }
.np-ticker__item { flex: none; display: flex; align-items: center; gap: ${space.s3}; padding: 0 ${space.s6};
  font-size: ${text.lg}; white-space: nowrap; }
.np-ticker__item::before { content: ''; width: ${size.badgeDot}; height: ${size.badgeDot};
  border-radius: ${radius.pill}; background: var(--np-tone); }
.np-ticker__empty { padding: 0 ${space.s6}; color: ${colour.muted}; font-size: ${text.lg}; }
@keyframes np-ticker { from { transform: translateX(0); } to { transform: translateX(-100%); } }
`;

const toast = `
.np-toast-region { position: fixed; right: ${space.s5}; bottom: ${space.s5}; display: grid; gap: ${space.s3};
  width: min(${size.toast}, 100%); z-index: 10; }
.np-toast { display: grid; grid-template-columns: 1fr auto; gap: ${space.s2} ${space.s4}; align-items: start;
  background: ${colour.raised}; border: ${line.hairline} solid ${colour.border}; border-left: ${space.s2} solid var(--np-tone);
  border-radius: ${radius.md}; padding: ${space.s4}; animation: np-toast-in ${motion.base} ${motion.ease}; }
.np-toast__title { margin: 0; font-weight: ${weight.bold}; font-size: ${text.md}; color: var(--np-tone); }
.np-toast__body { margin: 0; font-size: ${text.md}; grid-column: 1; }
.np-toast__close { grid-column: 2; grid-row: 1 / span 2; }
@keyframes np-toast-in { from { opacity: 0; transform: translateY(${space.s4}); } to { opacity: 1; transform: none; } }
`;

const gallery = `
.np-gallery { display: grid; gap: ${space.s6}; max-width: ${size.galleryMax}; margin: 0 auto; }
.np-gallery h1 { font-size: ${text.xl}; margin: 0; }
.np-gallery__note { color: ${colour.muted}; margin: 0; }
.np-gallery__section { display: grid; gap: ${space.s4}; }
.np-gallery__section h2 { font-size: ${text.lg}; margin: 0; border-bottom: ${line.hairline} solid ${colour.border}; }
.np-gallery__row { display: flex; flex-wrap: wrap; gap: ${space.s5}; align-items: flex-start; }
.np-gallery__state { margin: 0; display: grid; gap: ${space.s2}; width: ${size.gallery}; }
.np-gallery__state figcaption { font-family: ${font.mono}; font-size: ${text.sm}; color: ${colour.muted}; }
.np-gallery__state .np-toast-region { position: static; width: 100%; }
.np-gallery__wide { width: 100%; }
.np-gallery__elf { width: ${size.gauge}; }
.np-gallery__elf--mini { width: ${size.touchLg}; }
`;

// The mascot. Each part turns about its own joint, given as a share of the drawing's 240 by 320 box
// (transform-box: view-box), so the same CSS fits it at any size. A mini one only hops.
const mascot = `
.np-mascot { display: block; width: 100%; height: auto; overflow: visible; }
.np-mascot * { transform-box: view-box; }
.np-mascot--running .np-mascot__bob { animation: np-mascot-bob ${motion.stride} ease-in-out infinite alternate; }
.np-mascot--running .np-mascot__leg--left { transform-origin: 43.3% 76.3%; animation: np-mascot-leg ${motion.stride} ease-in-out infinite alternate; }
.np-mascot--running .np-mascot__leg--right { transform-origin: 56.7% 76.3%; animation: np-mascot-leg ${motion.stride} ease-in-out infinite alternate-reverse; }
.np-mascot--running .np-mascot__arm--left { transform-origin: 37.5% 59.4%; animation: np-mascot-arm-left calc(${motion.stride} * 1.2) ease-in-out infinite alternate; }
.np-mascot--running .np-mascot__arm--right { transform-origin: 62.5% 59.4%; animation: np-mascot-arm-right calc(${motion.stride} * 1.45) ease-in-out infinite alternate; }
.np-mascot--running .np-mascot__head { transform-origin: 50% 56.9%; animation: np-mascot-head calc(${motion.stride} * 2) ease-in-out infinite alternate; }
.np-mascot--running .np-mascot__hat { transform-origin: 50% 26.3%; animation: np-mascot-hat ${motion.stride} ease-in-out infinite alternate; }
.np-mascot__drop { opacity: 0; }
.np-mascot--running .np-mascot__drop { animation: np-mascot-drop calc(${motion.stride} * 5) ease-out infinite; }
.np-mascot--running .np-mascot__drop--a { --np-dx: -14%; --np-dy: -8%; }
.np-mascot--running .np-mascot__drop--b { --np-dx: 16%; --np-dy: -9%; animation-delay: calc(${motion.stride} * 1.7); }
.np-mascot--running .np-mascot__drop--c { --np-dx: -17%; --np-dy: 2%; animation-delay: calc(${motion.stride} * 3.3); }
.np-mascot--running .np-mascot__hop { animation: np-mascot-hop calc(${motion.stride} * 1.1) ease-in-out infinite alternate; }
@keyframes np-mascot-bob { to { transform: translateY(-3.8%); } }
@keyframes np-mascot-leg { from { transform: rotate(26deg); } to { transform: rotate(-26deg); } }
@keyframes np-mascot-arm-left { from { transform: rotate(-40deg); } to { transform: rotate(30deg); } }
@keyframes np-mascot-arm-right { from { transform: rotate(40deg); } to { transform: rotate(-30deg); } }
@keyframes np-mascot-head { from { transform: rotate(-7deg); } to { transform: rotate(7deg); } }
@keyframes np-mascot-hat { from { transform: translateY(0) rotate(8deg); } to { transform: translateY(-5%) rotate(-10deg); } }
@keyframes np-mascot-drop { 0% { opacity: 0; transform: translate(0, 0); } 15% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--np-dx), var(--np-dy)); } }
@keyframes np-mascot-hop { to { transform: translateY(-7%) rotate(6deg); } }
`;

// With reduced motion every duration is zero and nothing loops. The ticker stands still and wraps,
// so every item stays readable.
const reducedMotion = `
@media (prefers-reduced-motion: reduce) {
  :root { --np-motion-fast: ${motion.instant}; --np-motion-base: ${motion.instant}; --np-motion-slow: ${motion.instant};
    --np-motion-siren: ${motion.instant}; --np-motion-stripes: ${motion.instant}; --np-motion-slam: ${motion.instant}; --np-motion-stride: ${motion.instant}; }
  .np-root *, .np-root *::before, .np-root *::after { animation: none !important; transition: none !important; }
  .np-ticker { height: auto; min-height: ${size.ticker}; overflow: visible; }
  .np-ticker__lane { flex-wrap: wrap; }
  .np-ticker__lane[aria-hidden='true'] { display: none; }
  .np-ticker__item { white-space: normal; padding: ${space.s3} ${space.s5}; }
}
`;

/** The whole stylesheet, tokens first. One string, written into a `<style>` by `KitTheme`. */
export const kitCss = (): string =>
  [
    themeCss(),
    base,
    panel,
    card,
    badge,
    button,
    meter,
    gauge,
    ticker,
    toast,
    gallery,
    mascot,
    reducedMotion,
  ].join('\n');
