import { v } from '../../ui-kit';

// The remote's stylesheet, on top of the kit's. Tokens only. Every control is at least `size.touch`
// tall, above the 44 px a thumb needs.

const { colour, weight, text, leading, space, radius, line, size, font } = v;

export const remoteCss = (): string => `
.np-remote { max-width: ${size.phoneMax}; margin: 0 auto; display: grid; gap: ${space.s5}; }
.np-remote h1, .np-remote h2 { margin: 0; line-height: ${leading.tight}; }
.np-remote h1 { font-size: ${text.xl}; }
.np-remote h2 { font-size: ${text.lg}; }
.np-remote__status { margin: 0; padding: ${space.s3} ${space.s4}; border: ${line.thick} dashed ${colour.warn};
  border-radius: ${radius.md}; color: ${colour.warn}; font-weight: ${weight.bold}; }
.np-remote__status[data-link='live'] { border-style: solid; border-color: ${colour.good}; color: ${colour.good}; }
.np-remote__status[data-link='failed'] { border-color: ${colour.bad}; color: ${colour.bad}; }
.np-remote__problem { margin: 0; color: ${colour.bad}; font-weight: ${weight.bold}; }
.np-remote__sent { margin: 0; color: ${colour.good}; font-weight: ${weight.bold}; }
.np-remote__readout { display: flex; flex-wrap: wrap; gap: ${space.s4}; align-items: baseline; margin: 0; }
.np-remote__readout strong { font-family: ${font.mono}; font-size: ${text.xl}; color: ${colour.accent}; }
.np-remote__readout span { color: ${colour.muted}; font-size: ${text.md}; }
.np-remote__group { display: grid; gap: ${space.s3}; margin: 0; padding: 0; border: 0; }
.np-remote__group legend { padding: 0; margin-bottom: ${space.s2}; font-size: ${text.lg}; font-weight: ${weight.bold}; }
.np-remote__row { display: flex; flex-wrap: wrap; gap: ${space.s3}; }
.np-remote__row > .np-button { flex: 1 1 ${size.phoneButton}; min-height: ${size.touch}; touch-action: manipulation; }
.np-remote__field { display: grid; gap: ${space.s2}; color: ${colour.muted}; font-size: ${text.md}; }
.np-remote__field select { font: inherit; font-size: ${text.md}; color: ${colour.text}; background: ${colour.raised};
  border: ${line.thick} solid ${colour.border}; border-radius: ${radius.md}; min-height: ${size.touch};
  padding: ${space.s2} ${space.s3}; }
`;
