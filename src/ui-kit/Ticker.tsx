import { cssVars } from './cssVars';
import { tickerDuration, type Tone } from './tokens';

export interface TickerItem {
  id: string;
  text: string;
  tone?: Tone;
}

/**
 * A strip of short messages that scrolls past. With reduced motion it stands still and wraps. A
 * single item does not scroll, and an empty ticker says so.
 */
export function Ticker({
  label,
  items,
  empty = 'Nothing to report',
}: {
  label: string;
  items: readonly TickerItem[];
  empty?: string;
}) {
  const scroll = items.length > 1;
  const lane = (hidden: boolean) => (
    <ul
      className="np-ticker__lane"
      data-scroll={scroll ? 'true' : 'false'}
      aria-hidden={hidden ? 'true' : undefined}
    >
      {items.map((item) => (
        <li key={item.id} className="np-ticker__item" data-tone={item.tone ?? 'neutral'}>
          {item.text}
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className="np-ticker"
      data-kit="ticker"
      role="region"
      aria-label={label}
      data-state={items.length === 0 ? 'empty' : scroll ? 'scrolling' : 'single'}
      style={cssVars({ '--np-ticker-duration': tickerDuration(items.length) })}
    >
      {items.length === 0 ? (
        <span className="np-ticker__empty">{empty}</span>
      ) : (
        <>
          {lane(false)}
          {scroll ? lane(true) : null}
        </>
      )}
    </div>
  );
}
