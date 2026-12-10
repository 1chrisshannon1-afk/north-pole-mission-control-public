import { v } from '../../ui-kit';

// The lobby's stylesheet, on top of the kit's. Tokens only. The code takes the left of the screen at
// the height a projector can give it; the elves who have joined fill the right.

const { colour, font, weight, text, leading, space, radius, line, size, motion } = v;

export const lobbyCss = (): string => `
html { font-size: ${size.stageRoot}; }
.np-root:has(.np-lobby) { padding: 0; }
.np-lobby { position: fixed; inset: 0; display: grid; grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto auto; grid-template-areas: 'title title' 'code elves' 'problem problem' 'hint hint';
  gap: ${space.s4} ${space.s7}; padding: ${space.s5} ${space.s6}; overflow: hidden;
  /* Room under the hint for the foot: the offline notice and the sound pill share its line. */
  padding-bottom: calc(${size.stageFoot} + ${space.s2});
  background: ${colour.bg}; background-image: radial-gradient(ellipse at top, ${colour.raised}, ${colour.bg} 60%); }
.np-lobby__title { grid-area: title; margin: 0; font-size: ${text.stageBody}; font-weight: ${weight.bold};
  line-height: ${leading.tight}; color: ${colour.accent}; }
.np-lobby__code { grid-area: code; margin: 0; display: grid; align-content: center; justify-items: center; gap: ${space.s3}; }
.np-lobby__code svg { width: ${size.stageLobbyQr}; height: ${size.stageLobbyQr}; border-radius: ${radius.md}; }
.np-lobby__scan { font-size: ${text.stageBody}; font-weight: ${weight.bold}; color: ${colour.accent}; }
.np-lobby__room { font-family: ${font.mono}; font-size: ${text.stageBody}; font-weight: ${weight.bold};
  letter-spacing: ${space.s3}; padding-left: ${space.s3}; }
.np-lobby__status { width: ${size.stageLobbyQr}; margin: 0; padding: ${space.s3}; text-align: center;
  font-size: ${text.stageMin}; border: ${line.thick} dashed ${colour.border}; border-radius: ${radius.md}; }
.np-lobby__elves { grid-area: elves; display: flex; flex-direction: column; gap: ${space.s4}; min-width: 0; }
.np-lobby__count { margin: 0; font-size: ${text.stageHeadline}; font-weight: ${weight.bold}; line-height: ${leading.tight}; }
.np-lobby__count small { display: block; font-size: ${text.stageBody}; font-weight: ${weight.medium}; color: ${colour.muted}; }
.np-lobby__names { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-content: flex-start;
  gap: ${space.s3}; overflow: hidden; }
.np-lobby__name { padding: ${space.s3} ${space.s5}; font-size: ${text.stageBody}; font-weight: ${weight.bold};
  line-height: ${leading.tight};
  color: ${colour.ink}; background: ${colour.good}; border-radius: ${radius.pill};
  animation: np-lobby-pop ${motion.slow} ${motion.ease}; }
.np-lobby__more { padding: ${space.s3} ${space.s5}; font-size: ${text.stageBody}; color: ${colour.muted}; }
.np-lobby__waiting { margin: 0; font-size: ${text.stageBody}; color: ${colour.muted}; }
.np-lobby__problem { grid-area: problem; margin: 0; font-size: ${text.stageMin}; color: ${colour.bad}; }
.np-lobby__hint { grid-area: hint; margin: 0; font-size: ${text.stageMin}; color: ${colour.muted}; }
.np-lobby__hint kbd { font-family: ${font.mono}; padding: 0 ${space.s2}; border: ${line.thick} solid ${colour.border};
  border-radius: ${radius.sm}; color: ${colour.text}; }
@keyframes np-lobby-pop { from { transform: scale(0.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
`;
