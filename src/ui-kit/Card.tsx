import type { ReactNode } from 'react';
import type { Tone } from './tokens';

/** One item in a list or grid: a title, a body, and an optional footer line. */
export function Card({
  title,
  badge,
  footer,
  tone = 'neutral',
  selected = false,
  children,
}: {
  title?: string;
  badge?: ReactNode;
  footer?: ReactNode;
  tone?: Tone;
  selected?: boolean;
  children?: ReactNode;
}) {
  return (
    <article
      className="np-card"
      data-kit="card"
      data-tone={tone}
      data-selected={selected ? 'true' : 'false'}
      aria-current={selected ? 'true' : undefined}
    >
      {title !== undefined || badge !== undefined ? (
        <header className="np-card__head">
          {title !== undefined ? <h3 className="np-card__title">{title}</h3> : <span />}
          {badge}
        </header>
      ) : null}
      {children}
      {footer !== undefined ? <footer className="np-card__foot">{footer}</footer> : null}
    </article>
  );
}
