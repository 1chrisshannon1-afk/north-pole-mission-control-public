import type { ReactNode } from 'react';
import type { Tone } from './tokens';

/** A titled surface that groups related content. The tone colours its top edge. */
export function Panel({
  title,
  aside,
  tone = 'neutral',
  children,
}: {
  title?: string;
  /** Something small at the title's far end, such as a Badge. */
  aside?: ReactNode;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <section className="np-panel" data-kit="panel" data-tone={tone}>
      {title !== undefined || aside !== undefined ? (
        <header className="np-panel__head">
          {title !== undefined ? <h2 className="np-panel__title">{title}</h2> : <span />}
          {aside}
        </header>
      ) : null}
      {children}
    </section>
  );
}
