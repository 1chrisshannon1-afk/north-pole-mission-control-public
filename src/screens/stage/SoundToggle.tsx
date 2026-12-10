import type { AudioView } from '../../audio';
import { soundCss } from './soundCss';
import { soundLabel } from './soundModel';

/** The mute button, with the sound's state in words; the M key does the same. */
export function SoundToggle({ view, toggle }: { view: AudioView; toggle: () => void }) {
  const { icon, text, note } = soundLabel(view);
  return (
    <div className="np-sound" data-status={view.status}>
      <style>{soundCss()}</style>
      <button
        type="button"
        className="np-sound__button"
        aria-pressed={view.muted}
        disabled={view.status === 'unavailable'}
        onClick={toggle}
      >
        <span aria-hidden="true">{icon}</span>
        <span>{text}</span>
      </button>
      <span className="np-sound__key" aria-hidden="true">
        M
      </span>
      {note !== null ? (
        <span className="np-sound__note" role="status">
          {note}
        </span>
      ) : null}
    </div>
  );
}
