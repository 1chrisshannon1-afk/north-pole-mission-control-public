import { v } from '../../ui-kit';

// The phone's stylesheet, on top of the kit's. Tokens only. Every control is at least `size.touch`
// tall (3.5 rem, 56 px at the browser's default size), above the 44 px a thumb needs.

const { colour, alarm, weight, text, leading, tracking, space, radius, line, size, font, motion } =
  v;

export const phoneCss = (): string => `
.np-root:has(.np-phone) { padding: ${space.s2}; background: radial-gradient(ellipse at 50% 0%, ${colour.raised}, ${colour.bg} 65%) fixed; }
.np-phone { max-width: ${size.phoneMax}; margin: ${space.s2} auto; display: grid; gap: ${space.s4}; align-content: start;
  padding: ${space.s4}; background: ${colour.bg}; border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md}; }
.np-phone h1, .np-phone h2 { margin: 0; line-height: ${leading.tight}; }
.np-phone h2 { font-size: ${text.lg}; }
.np-phone__brand { font-size: ${text.sm}; font-weight: ${weight.bold}; text-transform: uppercase; letter-spacing: ${tracking.snug};
  color: ${colour.muted}; text-align: center; padding-bottom: ${space.s3};
  border-bottom: ${space.s2} solid transparent; border-image: repeating-linear-gradient(-45deg, ${alarm.red} 0 ${space.s2}, ${colour.text} ${space.s2} ${space.s4}) 1; }
.np-phone__hero { font-size: ${text.display}; line-height: ${leading.tight}; text-align: center; }
.np-phone__who { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: ${space.s2} ${space.s3}; }
.np-phone__who[data-compact='true'] .np-phone__name { display: none; }
.np-phone__who[data-compact='true'] .np-phone__status[data-link='live'] { display: none; }
.np-phone__who[data-compact='true']:has(.np-phone__status[data-link='live']) { display: none; }
.np-phone__name { font-size: ${text.md}; margin: 0; color: ${colour.muted}; }
.np-phone__name strong { color: ${colour.accent}; font-size: ${text.lg}; }
.np-phone__row { display: flex; flex-wrap: wrap; gap: ${space.s3}; align-items: center; }
.np-phone__row > .np-button { flex: 1 1 calc(${size.phoneButton} / 2); }
.np-phone__status { margin: 0; padding: ${space.s1} ${space.s3}; border: ${line.thick} dashed ${colour.warn};
  border-radius: ${radius.pill}; color: ${colour.warn}; font-size: ${text.sm}; font-weight: ${weight.bold}; }
.np-phone__status[data-link='live'] { border-style: solid; border-color: ${colour.good}; color: ${colour.good}; }
.np-phone__status[data-link='failed'] { border-color: ${colour.bad}; color: ${colour.bad}; }
.np-phone__problem { margin: 0; padding: ${space.s3} ${space.s4}; border: ${line.thick} solid ${colour.bad};
  border-radius: ${radius.md}; color: ${colour.bad}; font-weight: ${weight.bold}; }
.np-phone__left { margin: 0; font-size: ${text.md}; color: ${colour.muted}; }
.np-phone__left strong { font-family: ${font.mono}; color: ${colour.accent}; font-size: ${text.lg}; }
.np-phone__summary { margin: 0; padding: ${space.s5} ${space.s4}; font-size: ${text.xl}; font-weight: ${weight.bold};
  line-height: ${leading.tight}; text-align: center; color: ${colour.accent}; background: ${colour.panel};
  border: ${line.thick} solid ${colour.accent}; border-radius: ${radius.md}; overflow-wrap: anywhere; }
.np-phone__step { display: grid; gap: ${space.s4}; }
.np-phone__picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: ${space.s3}; }
.np-phone__region { margin: ${space.s3} 0 0; font-size: ${text.md}; color: ${colour.muted}; font-weight: ${weight.medium}; }
.np-pick { font: inherit; font-size: ${text.md}; font-weight: ${weight.medium}; color: ${colour.text}; background: ${colour.panel};
  border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md}; min-height: ${size.touch};
  padding: ${space.s2} ${space.s3}; cursor: pointer; display: flex; align-items: center; justify-content: center;
  gap: ${space.s2}; text-align: center; touch-action: manipulation;
  transition: transform ${motion.fast} ${motion.ease}, border-color ${motion.fast} ${motion.ease}; }
.np-phone__picks .np-pick { flex-direction: column; min-height: calc(${size.touch} * 1.4); gap: ${space.s1}; line-height: ${leading.tight}; }
.np-pick:active:not(:disabled) { transform: scale(0.96); border-color: ${colour.accent}; }
.np-pick[aria-pressed='true'] { border-color: ${colour.accent}; background: ${colour.raised}; color: ${colour.accent};
  font-weight: ${weight.bold}; }
.np-pick:disabled { cursor: not-allowed; border-style: dashed; color: ${colour.muted}; }
.np-pick__emoji { font-size: ${text.lg}; line-height: ${leading.tight}; }
.np-phone__tracking { display: grid; gap: ${space.s3}; margin: 0; padding: 0; list-style: none; }
.np-phone__tracking .np-card__head { flex-wrap: wrap; }
.np-phone__tracking .np-card__title { font-size: ${text.md}; }
.np-phone__line { margin: 0; font-size: ${text.md}; }
.np-phone .np-button { touch-action: manipulation; }
.np-phone__note { margin: 0; font-size: ${text.sm}; color: ${colour.muted}; }
.np-phone__toggles > .np-button { font-size: ${text.sm}; }
.np-phone__home { display: grid; gap: ${space.s4}; }
.np-phone__home .np-button { display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: ${space.s1}; width: 100%; min-height: calc(${size.touchLg} * 1.5); padding: ${space.s3} ${space.s4}; }
.np-phone__home .np-button[data-variant='primary']:not(:disabled) { box-shadow: 0 0 ${space.s5} ${colour.accent}; }
.np-phone__home .np-button[data-variant='secondary']:not(:disabled) { background: ${alarm.deep}; border-color: ${alarm.red};
  color: ${colour.text}; }
.np-phone__big { font-size: ${text.lg}; font-weight: ${weight.bold}; line-height: ${leading.tight}; }
.np-phone__count { font-size: ${text.sm}; font-weight: ${weight.medium}; font-family: ${font.mono}; }
.np-phone__field { display: grid; gap: ${space.s2}; color: ${colour.muted}; font-size: ${text.md}; text-align: center; }
.np-phone__input { font: inherit; font-size: ${text.lg}; font-weight: ${weight.bold}; color: ${colour.accent}; text-align: center;
  background: ${colour.panel}; border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md};
  min-height: ${size.touchLg}; padding: ${space.s2} ${space.s3}; width: 100%; box-sizing: border-box; }
.np-phone__input:focus-visible { border-color: ${colour.accent}; }
.np-phone__cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(${size.touchLg}, 1fr)); gap: ${space.s3}; }
.np-pick--card .np-pick__emoji { font-size: ${text.xxl}; }
.np-pick--card { flex-direction: column; width: 100%; min-height: calc(${size.touchLg} * 2); font-size: ${text.lg}; }
.np-flash { position: fixed; inset: 0; z-index: 10; display: grid; place-content: center; gap: ${space.s4};
  padding: ${space.s5}; border: 0; font: inherit; text-align: center; cursor: pointer; overflow: hidden;
  background: ${colour.accent}; color: ${colour.ink}; animation: np-flash ${motion.slow} ${motion.ease} 3; }
.np-flash__text { font-size: ${text.xl}; font-weight: ${weight.bold}; line-height: ${leading.tight}; position: relative; }
.np-flash__close { font-size: ${text.md}; position: relative; }
.np-flash__confetti { position: absolute; inset: 0; pointer-events: none; }
.np-flash__bit { position: absolute; top: -5%; width: ${space.s3}; height: ${space.s2}; border-radius: ${radius.sm};
  background: ${colour.info}; animation: np-confetti ${motion.slow} ${motion.ease} 3 both; }
.np-flash__bit:nth-child(5n + 1) { background: ${colour.bad}; }
.np-flash__bit:nth-child(5n + 2) { background: ${colour.good}; }
.np-flash__bit:nth-child(5n + 3) { background: ${colour.panel}; }
.np-flash__bit:nth-child(5n + 4) { background: ${colour.warn}; }
${[4, 12, 20, 28, 36, 44, 52, 60, 68, 76, 84, 92]
  .map(
    (left, i) =>
      `.np-flash__bit:nth-child(${String(i + 1)}) { left: ${String(left)}%; animation-delay: calc(${motion.fast} * ${String(i % 4)}); }`,
  )
  .join('\n')}
.np-finale-card { display: grid; gap: ${space.s4}; padding: ${space.s5} ${space.s4}; text-align: center;
  background: radial-gradient(circle at 50% 0%, ${colour.raised}, ${colour.panel} 70%);
  border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md}; }
.np-finale-card h2 { font-size: ${text.xl}; }
.np-finale-card[data-saved='true'] { border-color: ${colour.good}; }
.np-finale-card[data-saved='false'] { border-color: ${colour.bad}; }
.np-finale-card[data-outcome='justSaved'] { border-color: ${colour.warn}; }
.np-finale-card__why { margin: 0; color: ${colour.muted}; }
.np-finale-card__readiness { margin: 0; font-size: ${text.md}; color: ${colour.muted}; }
.np-finale-card__readiness strong { display: block; font-family: ${font.mono}; font-size: ${text.display}; line-height: ${leading.tight}; color: ${colour.text}; }
.np-finale-card[data-saved='true'] .np-finale-card__readiness strong { color: ${colour.good}; }
.np-finale-card[data-saved='false'] .np-finale-card__readiness strong { color: ${colour.bad}; }
.np-finale-card__chaos { margin: 0; padding-left: ${space.s5}; font-size: ${text.md}; text-align: left; display: grid; gap: ${space.s2}; }
.np-finale-card__chaos li[data-me='true'] { font-weight: ${weight.bold}; color: ${colour.accent}; }
.np-finale-card__link { margin: 0; font-size: ${text.md}; overflow-wrap: anywhere; }
.np-finale-card__link a { color: ${colour.accent}; }
.np-pick--card { background: repeating-linear-gradient(45deg, ${alarm.deep} 0 ${space.s3}, ${alarm.ink} ${space.s3} ${space.s5});
  border-color: ${alarm.red}; color: ${colour.text}; font-weight: ${weight.bold}; }
.np-pick--card[aria-pressed='true'] { background: ${alarm.red}; border-color: ${colour.warn}; color: ${colour.text}; }
.np-pick--card:disabled { color: ${colour.text}; border-style: solid; }
.np-pick--card:disabled:not([aria-pressed='true']) { opacity: 0.5; }
.np-chaos { position: fixed; inset: 0; z-index: 11; display: grid; place-content: center; justify-items: center;
  gap: ${space.s4}; padding: ${space.s7} ${space.s5}; border: 0; font: inherit; text-align: center; cursor: pointer;
  overflow: hidden; color: ${colour.text};
  background: radial-gradient(circle at 50% 40%, ${alarm.red}, ${alarm.deep} 80%);
  animation: np-siren ${motion.slow} ease-in-out infinite alternate; }
.np-chaos__stripe { position: absolute; left: 0; right: 0; height: ${space.s6};
  background: repeating-linear-gradient(-45deg, ${colour.warn} 0 ${space.s4}, ${alarm.ink} ${space.s4} ${space.s6});
  background-size: calc(${space.s6} * 1.4142) ${space.s6}; animation: np-stripe ${motion.slow} linear infinite; }
.np-chaos__stripe--top { top: 0; }
.np-chaos__stripe--bottom { bottom: 0; animation-direction: reverse; }
.np-chaos__siren { font-size: ${text.xl}; line-height: ${leading.tight}; position: relative; }
.np-chaos__ring { position: relative; width: calc(${space.s7} * 3); height: calc(${space.s7} * 3); display: grid; place-items: center; }
.np-chaos__ring svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
.np-chaos__ring circle { fill: none; stroke-width: 9; }
.np-chaos__track { stroke: ${colour.text}; opacity: 0.2; }
.np-chaos__run { stroke: ${colour.warn}; stroke-dasharray: 283; animation: np-drain calc(${motion.slow} * 5) linear both; }
.np-chaos__count { position: relative; font-family: ${font.mono}; font-size: ${text.xxl}; font-weight: ${weight.bold};
  color: ${colour.warn}; line-height: ${leading.tight}; }
.np-chaos__text { position: relative; display: grid; gap: ${space.s2}; justify-items: center; }
.np-chaos__kicker { font-size: ${text.md}; font-weight: ${weight.bold}; color: ${colour.warn}; text-transform: uppercase;
  letter-spacing: ${space.s1}; }
.np-chaos__title { font-size: ${text.xl}; font-weight: ${weight.bold}; line-height: ${leading.tight};
  overflow-wrap: anywhere; }
.np-chaos__sub { font-size: ${text.md}; }
.np-chaos__close { position: relative; font-size: ${text.sm}; color: ${colour.muted}; }
.np-help { position: fixed; inset: 0; z-index: 9; display: flex; flex-direction: column; gap: ${space.s3};
  padding: ${space.s4}; box-sizing: border-box; background: radial-gradient(circle at 50% 0%, ${alarm.red}, ${alarm.deep} 70%);
  color: ${colour.text}; text-align: center; }
.np-help > * { width: 100%; max-width: ${size.phoneMax}; align-self: center; }
.np-help__broke { margin: 0; font-size: ${text.lg}; font-weight: ${weight.bold}; line-height: ${leading.tight}; color: ${colour.warn}; overflow-wrap: anywhere; }
.np-help__fix { margin: ${space.s1} 0 0; font-size: ${text.md}; }
.np-help__clock { margin: 0; display: flex; align-items: baseline; justify-content: center; gap: ${space.s2}; font-size: ${text.md}; }
.np-help__clock strong { font-family: ${font.mono}; font-size: ${text.display}; line-height: ${leading.tight}; color: ${colour.warn}; }
.np-help__meter { height: ${space.s7}; background: ${alarm.ink}; border: ${line.thick} solid ${colour.text}; border-radius: ${radius.pill};
  overflow: hidden; }
.np-help__fill { display: block; height: 100%; background: ${colour.good}; transition: width ${motion.base} ${motion.ease}; }
.np-help__line { margin: 0; display: flex; justify-content: space-between; align-items: baseline; font-family: ${font.mono}; font-size: ${text.md}; }
.np-help__line strong { font-size: ${text.lg}; color: ${colour.good}; }
.np-help__tap { position: relative; overflow: hidden; flex: 1 1 auto; min-height: calc(${size.touchLg} * 2); font: inherit;
  font-size: ${text.xl}; font-weight: ${weight.bold}; color: ${alarm.ink}; background: ${colour.warn};
  border: ${line.thick} solid ${colour.text}; border-radius: ${radius.md}; cursor: pointer; touch-action: manipulation;
  user-select: none; -webkit-user-select: none; box-shadow: 0 ${space.s2} 0 ${colour.accent};
  transition: transform ${motion.fast} ${motion.ease}, box-shadow ${motion.fast} ${motion.ease}; }
.np-help__tap:active:not(:disabled) { transform: translateY(${space.s2}) scale(0.98); box-shadow: none; filter: brightness(1.15); }
.np-help__tap:disabled { background: ${colour.raised}; color: ${colour.muted}; cursor: not-allowed; box-shadow: none; }
.np-help__burst { position: absolute; left: 50%; top: 30%; margin-left: calc(${space.s6} * -1); font-family: ${font.mono};
  font-size: ${text.xxl}; line-height: ${leading.tight}; color: ${alarm.red}; pointer-events: none;
  animation: np-burst ${motion.slow} ${motion.ease} both; }
.np-help__mine { margin: 0; font-size: ${text.md}; color: ${colour.muted}; }
.np-help__mine strong { display: inline-block; font-family: ${font.mono}; font-size: ${text.xl}; color: ${colour.text};
  animation: np-bump ${motion.base} ${motion.ease}; }
.np-end { position: fixed; inset: 0; z-index: 10; margin: 0; padding: ${space.s5}; display: grid; place-content: center;
  justify-items: center; gap: ${space.s4}; border: 0; overflow: hidden; font: inherit; color: ${colour.text}; text-align: center;
  cursor: pointer; background: radial-gradient(circle at 50% 35%, ${colour.panel}, ${colour.bg} 80%);
  animation: np-pop ${motion.slow} ${motion.ease} both; }
.np-end[data-tone='good'] { background: radial-gradient(circle at 50% 35%, ${colour.calm}, ${colour.bg} 85%); }
.np-end[data-tone='bad'] { background: radial-gradient(circle at 50% 35%, ${alarm.deep}, ${alarm.ink} 85%); }
.np-end[data-live='false'] { cursor: default; }
.np-end[data-live='false'] .np-end__close { visibility: hidden; }
.np-shield { position: fixed; inset: 0; z-index: 12; background: transparent; }
.np-end__emoji { position: relative; font-size: ${text.display}; line-height: ${leading.tight}; }
.np-end__headline { position: relative; font-size: ${text.xl}; line-height: ${leading.tight}; max-width: ${size.phoneMax}; }
.np-end[data-tone='good'] .np-end__headline { color: ${colour.good}; }
.np-end[data-tone='warn'] .np-end__headline { color: ${colour.warn}; }
.np-end[data-tone='bad'] .np-end__headline { color: ${colour.bad}; }
.np-end__helped { position: relative; font-size: ${text.lg}; font-weight: ${weight.bold}; color: ${colour.accent}; max-width: ${size.phoneMax}; }
.np-end__close { position: relative; font-size: ${text.sm}; color: ${colour.muted}; }
@keyframes np-siren { from { filter: brightness(1); } to { filter: brightness(1.35); } }
@keyframes np-stripe { to { background-position: calc(${space.s6} * 1.4142) 0; } }
@keyframes np-drain { to { stroke-dashoffset: 283; } }
@keyframes np-burst { from { opacity: 1; transform: translateY(0) scale(1); } to { opacity: 0; transform: translateY(calc(${space.s7} * -2)) scale(1.5); } }
@keyframes np-bump { from { transform: scale(1.8); color: ${colour.warn}; } to { transform: scale(1); } }
@keyframes np-pop { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: scale(1); } }
@keyframes np-flash { from { filter: brightness(1.6); } to { filter: brightness(1); } }
@keyframes np-confetti { from { top: -5%; transform: rotate(0deg); } to { top: 105%; transform: rotate(540deg); } }
`;
