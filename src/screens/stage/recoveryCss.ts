import { v } from '../../ui-kit';

// The recovery panel's stylesheet, on top of Mission Control's. Tokens only, like the rest.

const { colour, font, weight, text, leading, space, radius, line, size } = v;

export const recoveryCss = (): string => `
.np-recover { position: absolute; z-index: 5; left: ${space.s5}; bottom: calc(${size.touchLg} + ${space.s6});
  width: ${size.stageRecover}; max-height: calc(100% - ${space.s7}); overflow: hidden; display: grid; gap: ${space.s2};
  padding: ${space.s4}; background: ${colour.panel}; border: ${line.thick} solid ${colour.accent};
  border-radius: ${radius.md}; }
.np-recover__head { display: flex; align-items: center; justify-content: space-between; gap: ${space.s4}; }
.np-recover__title { margin: 0; font-size: ${text.lg}; font-weight: ${weight.bold}; color: ${colour.accent};
  line-height: ${leading.tight}; }
.np-recover__form { display: grid; grid-template-columns: ${size.stageRecoverLabel} minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: center; gap: ${space.s2} ${space.s3}; }
.np-recover__form .np-button { min-height: ${size.touch}; padding: ${space.s2} ${space.s4}; font-size: ${text.md}; }
.np-recover__name + .np-recover__field:nth-last-child(2) { grid-column: 2 / span 2; }
.np-recover__name { margin: 0; font-size: ${text.md}; font-weight: ${weight.bold}; }
.np-recover__field { min-width: 0; display: grid; gap: 0; font-size: ${text.sm}; color: ${colour.muted}; }
.np-recover__field select { font: inherit; font-family: ${font.display}; font-size: ${text.md}; color: ${colour.text};
  background: ${colour.raised}; border: ${line.hairline} solid ${colour.border}; border-radius: ${radius.sm};
  min-height: ${size.touch}; padding: 0 ${space.s2}; width: 100%; min-width: 0; }
.np-recover__hint { margin: 0; font-size: ${text.sm}; color: ${colour.muted}; }

.np-mc__team[draggable='true'] { cursor: grab; }
.np-mc__station[data-drop='true'] { outline: ${line.thick} dashed ${colour.accent}; outline-offset: ${space.s1}; }
`;
