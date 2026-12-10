import { v } from '../../ui-kit';

// The sound control's stylesheet. Tokens only, like the rest.

const { colour, text, space, radius, line, size } = v;

export const soundCss = (): string => `
.np-sound { position: fixed; z-index: 10; left: 50%; bottom: ${space.s1}; transform: translateX(-50%);
  display: flex; align-items: center; gap: ${space.s3}; max-width: calc(100% - ${space.s6});
  padding: ${space.s1} ${space.s4}; background: ${colour.panel}; border: ${line.hairline} solid ${colour.border};
  border-radius: ${radius.pill}; font-size: ${text.sm}; color: ${colour.muted}; }
.np-sound__button { font: inherit; color: ${colour.text}; background: transparent; border: 0; cursor: pointer;
  min-height: 0; padding: 0 ${space.s2}; display: inline-flex; align-items: center; gap: ${space.s2}; }
.np-sound__button:disabled { cursor: default; color: ${colour.muted}; }
.np-sound__key { padding: 0 ${space.s2}; border: ${line.hairline} solid ${colour.border}; border-radius: ${radius.sm}; }
.np-sound__note { color: ${colour.warn}; }
/* On the globe the middle of the bottom edge is the caption's ("Delivered ... of 29 cities"), and the finale's foot
   uses the width: the pill moves to the left corner, above the offline notice. */
body:has(.np-eve, .np-finale) .np-sound { left: ${space.s3}; bottom: calc(${size.stageFoot} + ${space.s1}); transform: none; }
/* The pill sits over the stage's stacking, so it would lie across a dialog's buttons: it steps aside while one
   is open (the M key still works, and the pill is back when the dialog closes). */
body:has([role='dialog']) .np-sound { visibility: hidden; }
`;
