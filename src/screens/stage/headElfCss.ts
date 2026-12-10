import { v } from '../../ui-kit';

// The Head Elf panel's stylesheet, on top of Mission Control's. Tokens only, like the rest.

const { colour, font, weight, text, leading, space, radius, line, size, motion, plan } = v;

export const headElfCss = (): string => `
.np-explain { margin: 0; padding: ${space.s2} ${space.s4}; border-left: ${line.thick} solid ${colour.accent};
  background: ${colour.panel}; border-radius: ${radius.sm}; font-size: ${text.stageWish}; color: ${colour.text};
  display: flex; align-items: center; gap: ${space.s4}; }
/* At most two lines, then an ellipsis: the line wraps inside its box and never runs off the screen. */
.np-explain__line { flex: 1 1 0; min-width: 0; overflow: hidden; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
.np-explain .np-badge { flex: none; }
/* While a dialog is open a toast goes under it, so it can never lie across a dialog's buttons (Approve, Not now,
   Done). With the small Ask panel the toast also moves to the top left, where it stays in view. */
.np-mc:has([role='dialog']) .np-toast-region { z-index: 1; }
.np-mc[data-asking='true'] .np-toast-region { top: ${space.s5}; bottom: auto; left: ${space.s5}; right: auto;
  max-width: calc((100% - ${plan.width}) / 2 - 2 * ${space.s5}); }
.np-head { position: absolute; z-index: 5; right: ${space.s5}; bottom: calc(${size.touchLg} + ${space.s6});
  width: ${size.stageRecover}; max-height: calc(100% - ${space.s7}); overflow: hidden; display: grid; gap: ${space.s3};
  padding: ${space.s4}; background: ${colour.panel}; border: ${line.thick} solid ${colour.accent};
  border-radius: ${radius.md}; }
.np-head__top { display: flex; align-items: center; justify-content: space-between; gap: ${space.s4}; }
.np-head__title { margin: 0; font-size: ${text.lg}; font-weight: ${weight.bold}; color: ${colour.accent};
  line-height: ${leading.tight}; }
.np-head__ask { display: flex; gap: ${space.s3}; }
.np-head__ask .np-head__box { flex: 1; }
.np-head__box { font: inherit; font-family: ${font.display}; font-size: ${text.md}; color: ${colour.text};
  background: ${colour.raised}; border: ${line.hairline} solid ${colour.border}; border-radius: ${radius.sm};
  min-height: ${size.touch}; padding: 0 ${space.s3}; min-width: 0; }
.np-head__chips { display: flex; flex-wrap: wrap; gap: ${space.s3}; }
.np-head .np-button { min-height: ${size.touch}; padding: ${space.s2} ${space.s4}; font-size: ${text.md}; }
.np-head__hint { margin: 0; font-size: ${text.sm}; color: ${colour.muted}; }
.np-head__thinking { margin: 0; font-size: ${text.lg}; color: ${colour.info}; }
.np-head__dots { display: inline-block; animation: np-pulse ${motion.slow} ease-in-out infinite alternate; }
.np-head__note { margin: 0; padding: ${space.s3}; border-radius: ${radius.sm}; background: ${colour.raised};
  font-size: ${text.md}; }
.np-head__note[data-tone='bad'] { border-left: ${line.thick} solid ${colour.bad}; }

.np-head[data-view='plan'] { left: max(${space.s5}, calc((100% - ${plan.width}) / 2)); right: auto; bottom: auto;
  top: ${space.s5}; width: min(${plan.width}, calc(100% - 2 * ${space.s5}));
  height: calc(100% - 2 * ${space.s5}); max-height: none; padding: 0; background: transparent; border: 0;
  border-radius: 0; box-shadow: none; z-index: 10; }
.np-head[data-view='plan'] { display: flex; flex-direction: column; gap: ${space.s2}; }
.np-head[data-view='plan'] .np-head__title { display: none; }
.np-head[data-view='plan'] .np-head__top { justify-content: flex-end; }
.np-head[data-view='plan']:focus { outline: none; }
.np-head__card { display: flex; flex-direction: column; gap: ${space.s5}; flex: 1; min-height: 0; box-sizing: border-box;
  padding: ${space.s5} ${space.s6}; border-radius: ${radius.md}; overflow: hidden;
  background: linear-gradient(180deg, ${colour.raised}, ${colour.panel}); border: ${line.focus} solid ${colour.good};
  box-shadow: 0 ${space.s6} ${space.s7} ${colour.bg}; }
.np-head__card[data-source='ai'] { border-color: ${colour.info}; }
.np-head__card[data-source='playbook'] { border-color: ${colour.warn}; }
.np-head__card-head { display: flex; align-items: center; gap: ${space.s5}; }
.np-head__elf { font-size: ${plan.mascot}; line-height: 1; }
.np-head__card-heading { min-width: 0; flex: 1; }
.np-head__card-title { margin: 0; font-size: ${plan.title}; font-weight: ${weight.bold}; line-height: 1; }
.np-head__narration { margin: ${space.s2} 0 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: ${plan.subtitle}; color: ${colour.muted}; }
.np-head__badge { margin-left: auto; font-size: ${plan.badge}; font-weight: ${weight.bold}; white-space: nowrap; }
.np-head__badge .np-badge { font-size: ${plan.badge}; padding: ${space.s3} ${space.s5}; }
.np-head__source-note { margin: 0; font-size: ${text.lg}; color: ${colour.muted}; }
.np-head__steps { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: ${space.s3};
  flex: 1; min-height: 0; overflow: hidden; }
.np-head__step { display: grid; grid-template-columns: ${plan.iconColumn} minmax(0, 1fr); align-items: center;
  padding: ${space.s4} ${space.s5}; border-radius: ${radius.md}; background: ${colour.panel};
  border-left: ${line.focus} solid ${colour.border};
  transition: background ${motion.base} ${motion.ease}, border-color ${motion.base} ${motion.ease}; }
.np-head__step[data-step='waiting'] { border-left-color: ${colour.border}; }
.np-head__step[data-step='applying'] { background: ${colour.raised}; border-left-color: ${colour.accent}; }
.np-head__step[data-step='done'] { border-left-color: ${colour.good}; }
.np-head__step[data-step='refused'] { border-left-color: ${colour.bad}; }
.np-head__mark { font-size: ${plan.icon}; line-height: 1; }
.np-head__what { display: grid; gap: ${space.s1}; min-width: 0; }
.np-head__what strong { font-size: ${plan.action}; line-height: ${leading.tight}; }
.np-head__what small { font-size: ${plan.reason}; color: ${colour.muted}; line-height: ${leading.tight}; }
.np-head__what .np-head__refused { color: ${colour.bad}; }
.np-head__bottom { display: flex; align-items: center; gap: ${space.s6}; }
.np-head__readiness { margin: 0; display: flex; align-items: center; gap: ${space.s4};
  font-size: ${plan.figureLabel}; color: ${colour.muted}; }
.np-head__readiness strong { font-size: ${plan.figure}; line-height: 1; font-family: ${font.display}; color: ${colour.text}; }
.np-head__readiness .np-head__before { color: ${colour.bad}; }
.np-head__readiness .np-head__after { color: ${colour.good}; }
.np-head__ahead { display: inline-flex; flex-direction: column; align-items: center; gap: ${space.s1}; }
.np-head__forecast { font-size: ${text.lg}; color: ${colour.muted}; line-height: 1; }
.np-head__actions { margin-left: auto; display: flex; gap: ${space.s5}; align-items: center; }
.np-head__actions .np-button { min-height: ${size.touchLg}; padding: ${space.s4} ${space.s7};
  border-radius: ${radius.md}; font-family: ${font.display}; font-size: ${plan.approve}; }
.np-head__actions .np-button[data-variant='primary'] { background: ${colour.good}; border-color: ${colour.good};
  color: ${colour.ink}; }
.np-head__actions .np-button[data-variant='quiet'] { font-size: ${plan.decline}; color: ${colour.muted}; }
.np-head__actions .np-head__hint { font-size: ${text.lg}; }
`;
