import { v } from '../../ui-kit';

// The Christmas Eve takeover's stylesheet, on top of the kit's. Tokens only. The map fills the screen;
// the title, the delivered counter and the line saying where the sleigh is sit over it.

const { colour, weight, text, leading, space, radius } = v;
const { size } = v;

export const christmasEveCss = (): string => `
html { font-size: ${size.stageRoot}; }
.np-root:has(.np-eve) { padding: 0; }
.np-eve { position: fixed; inset: 0; z-index: 10; overflow: hidden; background: ${colour.bg};
  background-image: radial-gradient(ellipse at center, ${colour.raised}, ${colour.bg} 70%); }
.np-eve__map { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.np-eve__title { position: absolute; top: ${space.s5}; left: ${space.s6}; margin: 0; font-size: ${text.xl};
  font-weight: ${weight.bold}; line-height: ${leading.tight}; color: ${colour.accent}; }
.np-eve__count { position: absolute; top: ${space.s5}; right: ${space.s6}; margin: 0; text-align: right;
  font-size: ${text.display}; font-weight: ${weight.bold}; line-height: ${leading.tight}; color: ${colour.good}; }
.np-eve__count small { display: block; font-size: ${text.lg}; font-weight: ${weight.medium}; color: ${colour.muted}; }
.np-eve__where { position: absolute; left: 50%; bottom: ${space.s5}; transform: translateX(-50%); margin: 0;
  padding: ${space.s3} ${space.s5}; font-size: ${text.lg}; font-weight: ${weight.bold}; color: ${colour.text};
  background: ${colour.panel}; border-radius: ${radius.pill}; }
.np-eve__problem { position: absolute; inset: 0; display: grid; place-items: center; margin: 0;
  font-size: ${text.xl}; color: ${colour.bad}; }
`;
