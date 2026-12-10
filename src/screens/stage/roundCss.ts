import { v } from '../../ui-kit';

const { colour, weight, text, space, radius, line, font, motion } = v;

export const roundCss = (): string => `
.np-round { align-self: safe center; min-width: 0; margin: 0 0 0 ${space.s7}; padding: ${space.s3} ${space.s5};
  border-radius: ${radius.md}; border: ${line.thick} solid ${colour.alarm}; background: ${colour.panel};
  display: grid; grid-template-columns: auto minmax(0, 1fr); gap: ${space.s2} ${space.s5}; align-items: baseline;
  grid-template-areas: 'title title' 'by by' 'cost fix' 'meter meter' 'prompt prompt'; }
.np-round__title { grid-area: title; margin: 0; font-size: ${text.stageTitle}; font-weight: ${weight.bold}; line-height: 1.1; }
.np-round__by { grid-area: by; margin: 0; font-size: ${text.stageMin}; color: ${colour.muted}; }
.np-round__cost { grid-area: cost; margin: 0; font-size: ${text.stageMin}; color: ${colour.bad}; font-weight: ${weight.bold}; }
.np-round__fix { grid-area: fix; margin: 0; font-size: ${text.stageMin}; }
.np-round:not(:has(.np-round__cost)) .np-round__fix { grid-column: 1 / -1; }
.np-round__meter { grid-area: meter; position: relative; height: ${space.s7}; border-radius: ${radius.pill}; overflow: hidden;
  background: ${colour.raised}; }
.np-round__bar { position: absolute; inset: 0; transform-origin: left; transform: scaleX(var(--np-meter));
  background: ${colour.good}; transition: transform ${motion.slow} ${motion.ease}; }
.np-round[data-phase='tooSlow'] .np-round__bar { background: ${colour.warn}; }
.np-round__count { position: relative; display: grid; place-content: center; height: 100%;
  font-family: ${font.mono}; font-size: ${text.stageMin}; font-weight: ${weight.bold}; color: ${colour.text}; }
.np-round__prompt { grid-area: prompt; margin: 0; font-size: ${text.stageMin}; font-weight: ${weight.bold}; }
.np-round[data-phase='tooSlow'] .np-round__prompt { color: ${colour.warn}; }

.np-moment { display: flex; flex-wrap: wrap; align-items: baseline; gap: ${space.s1} ${space.s5};
  padding: ${space.s3} ${space.s5}; border-radius: ${radius.md}; border: ${line.thick} solid ${colour.good};
  color: ${colour.good}; font-size: ${text.stageBody}; animation: np-moment ${motion.slow} ${motion.ease}; }
.np-moment[data-outcome='missed'] { border-color: ${colour.bad}; color: ${colour.bad}; }
.np-moment span { font-size: ${text.stageMin}; color: ${colour.muted}; }
@keyframes np-moment { from { transform: scale(0.9); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.np-mc[data-cheer='true'] .np-mc__team { display: inline-block; animation: np-cheer ${motion.slow} ease-in-out infinite alternate; }
@keyframes np-cheer { from { transform: translateY(0); } to { transform: translateY(calc(-1 * ${space.s2})); } }
`;
