import type { HelpView } from './model';

/**
 * The full-screen HELP FIX IT: what broke, the fix, the seconds left and the room's meter, both big,
 * and one huge tap button. Each tap restarts a "+1" that floats up from the button and bumps this
 * phone's count, so a tap is always seen to land.
 */
export function HelpFixScreen({
  view,
  mine,
  onTap,
}: {
  view: HelpView;
  /** Taps this phone has put in this round. */
  mine: number;
  onTap: () => void;
}) {
  return (
    <section className="np-help" aria-label="Help fix it" data-live={view.canTap}>
      <header className="np-help__head">
        <p className="np-help__broke">⚠ {view.broke}</p>
        <p className="np-help__fix">Fix: {view.fix}</p>
      </header>
      <p className="np-help__clock">
        {view.canTap ? (
          <>
            <strong>{view.secondsLeft}</strong>
            <span>s left</span>
          </>
        ) : (
          <span>Waiting for the Head Elf</span>
        )}
      </p>
      <div
        className="np-help__meter"
        role="progressbar"
        aria-label="Room's fix meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={view.percent}
      >
        <span className="np-help__fill" style={{ width: `${String(view.percent)}%` }} />
      </div>
      <p className="np-help__line">
        <span>
          {view.taps} / {view.tapTarget} taps
        </span>
        <strong>{view.percent}%</strong>
      </p>
      <button
        type="button"
        className="np-help__tap"
        disabled={!view.canTap}
        onClick={onTap}
        onKeyDown={(event) => {
          // A held Enter fires a click on every repeat; one press is one tap.
          if (event.repeat) event.preventDefault();
        }}
      >
        {mine > 0 && view.canTap ? (
          <span className="np-help__burst" key={mine} aria-hidden="true">
            +1
          </span>
        ) : null}
        {view.canTap ? 'HELP FIX IT' : 'Too slow!'}
      </button>
      <p className="np-help__mine">
        You: <strong key={mine}>{mine}</strong>
      </p>
    </section>
  );
}
