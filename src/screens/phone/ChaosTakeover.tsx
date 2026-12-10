import { useEffect, useState } from 'react';
import { CHAOS_COUNT, CHAOS_SHOW_MS } from './model';

/**
 * The phone's chaos takeover, as the stage's chaos alert is: hazard stripes, a siren, red, and a
 * 3-2-1 count. With a name it says what this phone's card caused; until a disaster strikes it says
 * the card is on its way. A tap, or CHAOS_SHOW_MS, clears it. Reduced motion shows it standing still.
 */
export function ChaosTakeover({
  name,
  onClose,
  others = false,
  ms = CHAOS_SHOW_MS,
}: {
  /** The disaster this phone's card caused, or null while it has not struck. */
  name: string | null;
  onClose: () => void;
  /** True when another phone's card (or the Grinch) caused it: the phone says what broke, not "you caused". */
  others?: boolean;
  /** How long it stays up if not tapped away. */
  ms?: number;
}) {
  const [count, setCount] = useState(CHAOS_COUNT);

  useEffect(() => {
    const tick = setInterval(() => {
      setCount((n) => Math.max(1, n - 1));
    }, 1000);
    const done = setTimeout(onClose, ms);
    return () => {
      clearInterval(tick);
      clearTimeout(done);
    };
  }, [onClose, ms]);

  return (
    <button type="button" className="np-chaos" onClick={onClose}>
      <span className="np-chaos__stripe np-chaos__stripe--top" aria-hidden="true" />
      <span className="np-chaos__stripe np-chaos__stripe--bottom" aria-hidden="true" />
      <span className="np-chaos__siren" aria-hidden="true">
        🚨
      </span>
      <span className="np-chaos__ring" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle className="np-chaos__track" cx="50" cy="50" r="45" />
          <circle className="np-chaos__run" cx="50" cy="50" r="45" />
        </svg>
        <span className="np-chaos__count">{count}</span>
      </span>
      <span role="alert" className="np-chaos__text">
        <span className="np-chaos__kicker">⚠ Chaos alert</span>
        <span className="np-chaos__title">
          {others
            ? `${name ?? 'Disaster'}!`
            : name === null
              ? 'Your card is on its way!'
              : `You caused: ${name}!`}
        </span>
        <span className="np-chaos__sub">
          {others
            ? 'Get ready to help fix it!'
            : name === null
              ? 'Watch the big screen.'
              : 'Your name is on the big screen. Look up!'}
        </span>
      </span>
      <span className="np-chaos__close">Tap to close · you can still send wishes</span>
    </button>
  );
}
