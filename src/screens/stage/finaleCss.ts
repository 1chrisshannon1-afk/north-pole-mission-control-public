import { v } from '../../ui-kit';

// The finale's stylesheet, on top of the kit's. Tokens only, in the stage's own rem (see
// size.stageRoot), so the layout holds from 1920x1080 down to 1280x720. It is the big-screen treatment of
// Mission Control: one huge outcome, centred; Readiness and the show's numbers on the left; the Top Chaos
// Agent leaderboard on the right, where the room reads it; the way to the code small at the foot.
// Every word is at least `text.stageMin`.

const { colour, weight, text, leading, tracking, space, radius, line, size, font } = v;

export const finaleCss = (): string => `
html { font-size: ${size.stageRoot}; }
.np-root:has(.np-finale) { padding: 0; }
.np-finale { position: fixed; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto; grid-template-areas: 'head head' 'result side' 'foot foot';
  gap: ${space.s4} ${space.s7}; padding: ${space.s5} ${space.s7}; overflow: hidden; font-size: ${text.stageMin};
  line-height: ${leading.tight}; background: ${colour.bg};
  background-image: radial-gradient(ellipse at top, ${colour.raised}, ${colour.bg} 60%); }
.np-finale[data-tone='bad'] { background-image: radial-gradient(ellipse at top, ${colour.alarmGlow}, ${colour.alarmDeep} 75%); }
.np-finale__head { grid-area: head; text-align: center; }
.np-finale__headline { margin: 0; font-size: ${text.stageHeadline}; font-weight: ${weight.bold}; line-height: ${leading.tight}; }
.np-finale[data-tone='good'] .np-finale__headline { color: ${colour.good}; }
.np-finale[data-tone='warn'] .np-finale__headline { color: ${colour.warn}; }
.np-finale[data-tone='bad'] .np-finale__headline { color: ${colour.bad}; }
.np-finale__sub { margin: ${space.s2} 0 0; font-size: ${text.stageBody}; color: ${colour.muted}; }

.np-finale__result { grid-area: result; align-self: center; display: flex; flex-direction: column; gap: ${space.s5};
  min-width: 0; align-items: center; }
.np-finale__readiness { margin: 0; text-align: center; font-family: ${font.mono}; font-size: ${text.stageHero};
  font-weight: ${weight.bold}; line-height: 1; }
.np-finale[data-tone='good'] .np-finale__readiness { color: ${colour.good}; }
.np-finale[data-tone='warn'] .np-finale__readiness { color: ${colour.warn}; }
.np-finale[data-tone='bad'] .np-finale__readiness { color: ${colour.bad}; }
.np-finale__readiness small { display: block; margin-top: ${space.s2}; font-family: ${font.display};
  font-size: ${text.stageMin}; font-weight: ${weight.bold}; letter-spacing: ${tracking.wide}; text-transform: uppercase;
  color: ${colour.muted}; }
.np-finale__numbers { margin: 0; width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: ${space.s3}; }
.np-finale__number { display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: ${space.s3} ${space.s2}; text-align: center; background: ${colour.panel}; border-radius: ${radius.md}; }
.np-finale__number dt { order: 2; font-size: ${text.stageMin}; color: ${colour.muted}; }
.np-finale__number dd { order: 1; margin: 0; font-size: ${text.stageIcon}; font-weight: ${weight.bold}; line-height: 1; }

.np-finale__side { grid-area: side; align-self: center; display: flex; flex-direction: column; gap: ${space.s4}; min-width: 0; }
.np-finale__board h2 { margin: 0 0 ${space.s3}; font-size: ${text.stageBody}; font-weight: ${weight.bold};
  letter-spacing: ${tracking.wide}; color: ${colour.accent}; }
.np-finale__chaos { list-style: none; margin: 0; padding: 0; display: grid; gap: ${space.s2}; counter-reset: rank;
  font-size: ${text.stageWish}; }
.np-finale__chaos li { counter-increment: rank; display: flex; flex-wrap: wrap; align-items: baseline;
  justify-content: space-between; gap: ${space.s1} ${space.s4}; padding: ${space.s2} ${space.s5};
  background: ${colour.panel}; border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md}; }
.np-finale__chaos li::before { content: counter(rank); margin-right: ${space.s4}; color: ${colour.muted}; }
.np-finale__chaos li span:first-child { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
.np-finale__chaos li span:last-child { color: ${colour.muted}; }
.np-finale__chaos li:first-child { border-color: ${colour.warn}; border-width: ${line.focus}; background: ${colour.raised};
  font-size: ${text.stageBody}; font-weight: ${weight.bold}; }
.np-finale__chaos li:first-child::before { content: '👑'; color: inherit; }
.np-finale__chaos li:first-child span:last-child { color: ${colour.warn}; }
.np-finale__calm { margin: 0; font-size: ${text.stageBody}; color: ${colour.muted}; }
.np-finale__more { margin: ${space.s2} 0 0; color: ${colour.muted}; }

/* The sound pill (see soundCss) sits in the bottom left corner, so the foot starts clear of it. */
.np-finale__foot { grid-area: foot; display: flex; align-items: center; gap: ${space.s6}; padding-left: ${size.stagePill}; }
.np-finale__code { margin: 0 0 0 auto; display: flex; align-items: center; gap: ${space.s4}; min-width: 0; }
.np-finale__code h2 { margin: 0; font-size: ${text.stageMin}; font-weight: ${weight.bold}; color: ${colour.accent}; }
.np-finale__code svg { flex: none; width: ${size.stageQr}; height: ${size.stageQr}; border-radius: ${radius.md}; }
.np-finale__code-text { display: grid; gap: ${space.s1}; min-width: 0; }
.np-finale__link { font-family: ${font.mono}; font-size: ${text.stageMin}; overflow-wrap: anywhere; }
.np-finale__audit { margin: 0; font-size: ${text.stageMin}; }
.np-finale__audit a { color: inherit; text-decoration: underline; }
.np-finale__hint { margin: 0; font-size: ${text.stageMin}; color: ${colour.muted}; }
.np-finale__hint kbd { font-family: ${font.mono}; padding: 0 ${space.s2}; border: ${line.thick} solid ${colour.border};
  border-radius: ${radius.sm}; color: ${colour.text}; }
`;
