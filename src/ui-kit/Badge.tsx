import type { ReactNode } from 'react';
import type { Tone } from './tokens';

/** A short status label. The dot repeats the tone, so colour is never the only signal. */
export function Badge({
  tone = 'neutral',
  solid = false,
  children,
}: {
  tone?: Tone;
  solid?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className="np-badge"
      data-kit="badge"
      data-tone={tone}
      data-solid={solid ? 'true' : 'false'}
    >
      {children}
    </span>
  );
}
