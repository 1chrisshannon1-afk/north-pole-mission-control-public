import { useEffect, useState } from 'react';
import type { Moment, RoundView } from './roundModel';

/** Now, in epoch milliseconds, refreshed four times a second while a round is open. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, [active]);
  return now;
}

/** The open round: what broke and who played it, what it costs, the fix, the meter and the seconds left. */
export function RoundPanel({ view, plan }: { view: RoundView; plan?: string | undefined }) {
  return (
    <section
      className="np-round"
      aria-label="Disaster round"
      data-phase={view.tooSlow ? 'tooSlow' : 'helping'}
    >
      <h2 className="np-round__title">🚨 {view.title}</h2>
      <p className="np-round__by">Played by {view.by}</p>
      {view.cost !== null ? <p className="np-round__cost">{view.cost}</p> : null}
      {plan === undefined ? (
        <p className="np-round__fix">
          Fix: <strong>{view.fix}</strong>
        </p>
      ) : (
        <p className="np-round__fix" data-plan="accepted">
          Your taps carry out the Head Elf’s plan: <strong>{plan}</strong>
        </p>
      )}
      <div
        className="np-round__meter"
        role="meter"
        aria-label="Taps to fix it"
        aria-valuemin={0}
        aria-valuemax={view.target}
        aria-valuenow={Math.min(view.taps, view.target)}
        style={{ ['--np-meter' as string]: view.fill }}
      >
        <div className="np-round__bar" />
        <span className="np-round__count">
          {view.taps} / {view.target}
        </span>
      </div>
      <p className="np-round__prompt" role="status">
        {view.prompt}
        {view.tooSlow ? null : <span className="np-round__secs"> · {view.secondsLeft}s left</span>}
      </p>
    </section>
  );
}

/** The FIXED moment (or the missed one) after a round closes. */
export function RoundMoment({ moment }: { moment: Moment }) {
  return (
    <div className="np-moment" role="status" data-outcome={moment.outcome}>
      <strong>{moment.headline}</strong>
      <span>{moment.detail}</span>
    </div>
  );
}
