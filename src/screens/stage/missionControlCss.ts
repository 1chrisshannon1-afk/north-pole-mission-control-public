import { v } from '../../ui-kit';

// Mission Control's own stylesheet, on top of the kit's. Like the kit's, it names tokens only. The
// screen fills the window and never scrolls: the root size follows the window (`size.stageRoot`), so
// the whole layout scales from 1920x1080 down to 1280x720, and a 4:3 screen narrows it to 90 rem.
// The room reads one sentence and one number; every word it reads is at least `text.stageMin`.
// Only the host's controls (`.np-mc__host`) are smaller, since only the host reads them.

const { colour, font, weight, text, leading, tracking, space, radius, line, size, motion } = v;

/**
 * The headline's size: its own token, stepping down (never below the stage's minimum) when the rows around
 * the middle leave it less room than the tag, three lines of this and the detail need.
 */
const fit = (token: string): string =>
  `max(${text.stageMin}, min(${token}, calc((100cqh - ${size.stageStoryChrome}) / 3.3)))`;

/** The ring's arc: its set width, and never more than a tenth of a ring that was squeezed smaller. */
const arc = `min(${size.stageRingArc}, 9.8cqw)`;

export const missionControlCss = (): string => `
html { font-size: ${size.stageRoot}; }
.np-root:has(.np-mc) { padding: 0; }
.np-mc { position: fixed; inset: 0; overflow: hidden; display: grid;
  grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto minmax(0, 1fr) auto auto;
  padding-bottom: ${size.stageFoot}; box-sizing: border-box;
  grid-template-areas: 'top top' 'meta meta' 'banners banners' 'main main' 'floor floor' 'strip strip';
  font-size: ${text.stageMin}; line-height: ${leading.tight};
  background: ${colour.bg}; transition: background ${motion.slow} ${motion.ease}; }
.np-mc[data-tone='bad'] { background: radial-gradient(circle at 35% 50%, ${colour.alarmGlow}, ${colour.alarmDeep} 75%); }

.np-mc__top { grid-area: top; display: flex; flex-wrap: wrap; align-items: center;
  gap: ${space.s2} ${space.s5}; padding: ${space.s2} ${space.s6}; background: ${colour.panel}; }
.np-mc__top > .np-mc__host, .np-mc__top > .np-mc__qr { flex: none; }
.np-mc__wishes { flex: 1 1 ${size.stageWishes}; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: ${space.s4};
  font-size: ${text.stageWish}; color: ${colour.muted}; }
.np-mc__wishes .np-ticker { height: auto; }
.np-mc__wishes .np-ticker__item, .np-mc__wishes .np-ticker__empty { font-size: ${text.stageWish}; color: ${colour.accent};
  white-space: nowrap; }
.np-mc__qr { margin: 0; display: grid; grid-template-columns: auto auto; align-items: center; gap: ${space.s3};
  font-size: ${text.stageMin}; font-weight: ${weight.bold}; color: ${colour.accent}; }
.np-mc__qr figcaption { max-width: min-content; }
.np-mc__qr svg { width: ${size.stageQr}; height: ${size.stageQr}; border-radius: ${radius.sm}; }

.np-mc__meta { grid-area: meta; display: flex; flex-wrap: wrap; align-items: baseline; gap: ${space.s1} ${space.s6};
  padding: ${space.s2} ${space.s7} 0; font-size: ${text.stageMin}; color: ${colour.muted}; letter-spacing: ${tracking.wide}; }
.np-mc__title { margin: 0; font-size: ${text.stageMin}; font-weight: ${weight.bold}; color: ${colour.muted}; }
.np-mc__date { text-transform: uppercase; }
.np-mc__date strong { color: ${colour.text}; }
.np-mc__time { font-family: ${font.mono}; }
.np-mc__speeds { display: inline-flex; align-items: center; gap: ${space.s2}; font-family: ${font.mono}; }
.np-mc__speed { padding: 0 ${space.s2}; border-radius: ${radius.sm}; background: ${colour.accent}; color: ${colour.ink};
  font-weight: ${weight.bold}; }

.np-mc__banners { grid-area: banners; display: grid; grid-template-columns: minmax(0, 1fr); gap: ${space.s1}; padding: ${space.s2} ${space.s7} ${space.s1}; }
.np-mc__banners:empty { display: none; }
.np-mc__notices { display: grid; gap: ${space.s1}; margin: 0; padding: 0; list-style: none; }
.np-mc__notice { padding: ${space.s2} ${space.s5}; border-radius: ${radius.md}; background: ${colour.warn};
  color: ${colour.ink}; font-size: ${text.stageMin}; font-weight: ${weight.bold}; }
.np-mc__outcome { display: flex; flex-wrap: wrap; align-items: baseline; gap: ${space.s1} ${space.s5};
  padding: ${space.s3} ${space.s5}; border-radius: ${radius.md}; border: ${line.thick} solid ${colour.border};
  font-size: ${text.stageBody}; }
.np-mc__outcome[data-tone='good'] { border-color: ${colour.good}; color: ${colour.good}; }
.np-mc__outcome[data-tone='bad'] { border-color: ${colour.bad}; color: ${colour.bad}; }
.np-mc__outcome span { font-size: ${text.stageMin}; color: ${colour.muted}; }

/* The middle row is one box of its own, sized by what the rows around it leave (and never by what it
   holds): the story or the round card on the left, the gauge on the right. The gauge's ring takes the
   height it is given, so a round, the Head Elf's line and a notice together squeeze nothing over anything. */
.np-mc__main { grid-area: main; container-type: size; min-width: 0; min-height: 0; display: grid;
  grid-template-columns: minmax(0, 1fr) auto; column-gap: ${space.s5}; align-items: center; }
.np-mc__story { align-self: safe center; min-width: 0; padding-left: ${space.s7}; }
.np-mc__tag { display: inline-block; padding: ${space.s2} ${space.s5}; border-radius: ${radius.pill};
  font-size: ${text.stageMin}; font-weight: ${weight.bold}; letter-spacing: ${tracking.wide};
  background: ${colour.calm}; color: ${colour.good}; }
.np-mc__story[data-tone='warn'] .np-mc__tag { background: ${colour.warn}; color: ${colour.ink}; }
.np-mc__story[data-tone='bad'] .np-mc__tag { background: ${colour.alarm}; color: ${colour.alarmText};
  animation: np-pulse ${motion.slow} ease-in-out infinite alternate; }
.np-mc__headline { margin: ${space.s4} 0 ${space.s3}; font-size: ${fit(text.stageHeadline)}; font-weight: ${weight.bold};
  line-height: ${leading.tight}; overflow-wrap: break-word; }
.np-mc__headline em { font-style: normal; color: ${colour.good}; }
.np-mc__story[data-tone='warn'] .np-mc__headline em { color: ${colour.warn}; }
.np-mc__story[data-tone='bad'] .np-mc__headline em { color: ${colour.bad}; }
.np-mc__detail { margin: 0; font-size: ${text.stageBody}; color: ${colour.muted}; line-height: ${leading.tight}; }

.np-mc__gauge { align-self: center; display: grid; justify-items: center; gap: ${space.s3};
  padding-right: ${space.s5}; }
.np-mc__ready-label { font-size: ${text.stageMin}; font-weight: ${weight.bold}; color: ${colour.muted}; letter-spacing: ${tracking.wide}; }
.np-mc__ring { position: relative; width: min(${size.stageRing}, calc(100cqh - ${space.s3} - 1.1 * ${text.stageMin}));
  aspect-ratio: 1; display: grid; place-content: center; container-type: inline-size; }
.np-mc__arc { position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(var(--np-tone) calc(var(--np-fill) * 100%), ${colour.raised} 0);
  mask: radial-gradient(farthest-side, transparent calc(100% - ${arc}), ${colour.code} calc(100% - ${arc})); }
.np-mc__ring[data-state='no-reading'] .np-mc__arc { background: ${colour.raised}; }
.np-mc__ghost { position: absolute; left: 50%; bottom: 50%; width: ${line.focus}; height: calc(50% + ${space.s4});
  margin-left: calc(-0.5 * ${line.focus}); transform-origin: 50% 100%; transform: rotate(calc(var(--np-ghost) * 1turn));
  background: linear-gradient(${colour.text} calc(${arc} + ${space.s4}), transparent 0); }
.np-mc__ready-value[data-wide='true'] { font-size: min(${text.stageHeroWide}, 28.6cqw); }
.np-mc__ready-value { position: relative; font-family: ${font.mono}; font-size: min(${text.stageHero}, 39.3cqw); font-weight: ${weight.bold};
  line-height: 1; color: var(--np-tone); }

.np-mc__host { display: flex; gap: ${space.s2}; opacity: 0.85; }
.np-mc__host .np-button { font-size: ${text.lg}; padding: ${space.s2} ${space.s4}; }
/* At Christmas Eve the one button the host needs is the launch: the others keep their icons only,
   so the wishes keep their room (their names stay for screen readers). */
.np-mc[data-phase='christmasEve'] .np-mc__host-label:not([data-keep]) { position: absolute; width: ${line.hairline};
  height: ${line.hairline}; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.np-mc__host .np-button small { font-size: ${text.sm}; }

.np-mc__floor { grid-area: floor; height: ${size.stageFloor}; pointer-events: none; }
.np-mc__strip { grid-area: strip; display: flex; margin: 0; padding: 0; list-style: none;
  background: ${colour.panel}; border-top: ${line.thick} solid ${colour.raised}; }
.np-mc__chip { flex: 1 1 0; min-width: 0; display: grid; justify-items: center; align-content: center; gap: ${space.s1};
  padding: ${space.s2} ${space.s1}; text-align: center; border-right: ${line.thick} solid ${colour.raised};
  transition: flex-grow ${motion.slow} ${motion.ease}, background ${motion.slow} ${motion.ease}; }
.np-mc__chip:last-child { border-right: 0; }
.np-mc__chip-top { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; max-width: 100%;
  gap: ${space.s2}; font-size: ${text.stageIcon}; line-height: ${leading.normal}; }
.np-mc__chip-name { font-size: ${text.stageMin}; font-weight: ${weight.bold}; margin-top: ${space.s1}; }
.np-mc__chip-status { font-size: ${text.stageMin}; color: ${colour.muted}; letter-spacing: ${tracking.snug}; }
.np-mc__chip[data-tone='warn'] { box-shadow: inset 0 calc(-1 * ${line.focus}) 0 ${colour.warn}; }
.np-mc__chip[data-tone='warn'] .np-mc__chip-status { color: ${colour.warn}; font-weight: ${weight.bold}; }
.np-mc__chip[data-tone='bad'] { background: ${colour.alarm}; color: ${colour.alarmText}; }
.np-mc__chip[data-tone='bad'] .np-mc__chip-status { color: ${colour.alarmText}; font-weight: ${weight.bold}; }
.np-mc__chip[data-focus='true'] { flex-grow: 2.2; }
/* A station in trouble keeps room for its whole status word instead of running into its neighbour. */
.np-mc__chip[data-tone='bad'] { min-width: min-content; }
.np-mc__chip[data-focus='true'] .np-mc__chip-status { font-size: ${text.stageWish}; }
.np-mc__chip[data-drop='true'] { outline: ${line.focus} dashed ${colour.accent}; outline-offset: calc(-1 * ${line.focus}); }
/* A pile of teams wraps inside its own station, in the flow above the name, so it never spills onto a
   neighbour's name. */
.np-mc__teams { display: inline-flex; flex-wrap: wrap; justify-content: center; max-width: 100%; font-size: ${text.stageMin}; }
.np-mc__team { cursor: grab; line-height: 1; }
.np-mc__chip-top { margin-bottom: ${space.s1}; }
.np-mc__chip-name, .np-mc__chip-status { position: relative; z-index: 1; }
.np-mc__team[data-tired='true'] { opacity: 0.6; }

/* On a 4:3 screen a calm chip keeps its icon and a tick, and gives its room to the problem; the title
   gives its room to the date, and the host's buttons keep their icons (their names stay for screen readers). */
@media (max-aspect-ratio: 4/3) {
  .np-mc__chip:not([data-tone='bad']) .np-mc__chip-name { display: none; }
  .np-mc__title { display: none; }
  .np-mc__headline { font-size: ${fit(text.stageHeadlineNarrow)}; }
  .np-mc__ring { width: min(${size.stageRingNarrow}, calc(100cqh - ${space.s3} - 1.1 * ${text.stageMin})); }
  .np-mc__chip[data-tone='good'] .np-mc__chip-status { display: none; }
  .np-mc__chip[data-tone='good']::after { content: '✓'; font-size: ${text.stageMin}; font-weight: ${weight.bold};
    color: ${colour.good}; }
  .np-mc__host-label { position: absolute; width: ${line.hairline}; height: ${line.hairline}; overflow: hidden;
    clip-path: inset(50%); white-space: nowrap; }
}

.np-mc__sr { position: absolute; width: ${line.hairline}; height: ${line.hairline}; overflow: hidden;
  clip-path: inset(50%); white-space: nowrap; }
`;
