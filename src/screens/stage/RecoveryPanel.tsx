import { useEffect, useRef, type KeyboardEvent, type SyntheticEvent } from 'react';
import type { GameState, RecoveryAction } from '../../contracts';
import { Button } from '../../ui-kit';
import { recoveryControls, type Control } from './recovery';

function ControlForm({
  control,
  onRun,
}: {
  control: Control;
  onRun: (control: Control, action: RecoveryAction) => void;
}) {
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      control.fields.map((field) => {
        const entry = data.get(field.name);
        return [field.name, typeof entry === 'string' ? entry : ''];
      }),
    );
    const action = control.build(values);
    if (action !== null) onRun(control, action);
  };
  return (
    <form
      className="np-recover__form"
      aria-label={control.title}
      data-control={control.type}
      onSubmit={submit}
    >
      <h3 className="np-recover__name">{control.title}</h3>
      {control.fields.map((field) => (
        <label key={field.name} className="np-recover__field">
          <span>{field.label}</span>
          <select name={field.name} defaultValue={field.options[0]?.value}>
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <Button variant="secondary" type="submit">
        {control.submit}
      </Button>
    </form>
  );
}

/**
 * Every recovery action as a form: choose, press the button, and the action goes to the game. Each
 * part is a native control, so Tab reaches all of it and Enter presses it; Escape closes the panel.
 */
export function RecoveryPanel({
  state,
  onRun,
  onClose,
}: {
  state: GameState;
  onRun: (control: Control, action: RecoveryAction) => void;
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const controls = recoveryControls(state);

  // Focus moves into the panel when it opens; the screen puts it back when it closes.
  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('select')?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <section
      ref={panel}
      className="np-recover"
      role="dialog"
      aria-label="Fix it by hand"
      onKeyDown={onKeyDown}
    >
      <header className="np-recover__head">
        <h2 className="np-recover__title">🛠 FIX IT BY HAND</h2>
        <Button variant="quiet" onClick={onClose}>
          Close (Esc)
        </Button>
      </header>
      {controls.map((control) => (
        <ControlForm key={control.type} control={control} onRun={onRun} />
      ))}
      <p className="np-recover__hint">You can also drag a team onto a station.</p>
    </section>
  );
}
