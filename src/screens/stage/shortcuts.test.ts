import { describe, expect, it } from 'vitest';
import { shortcutFor, type ShortcutContext } from './shortcuts';

const running: ShortcutContext = {
  phase: 'running',
  paused: false,
  disaster: 'elfFlu',
};
const bodyOf = (key: string, context: ShortcutContext = running, shift = false) =>
  shortcutFor({ key, shiftKey: shift })?.body(context);

describe('the stage’s shortcuts', () => {
  it('send nothing in a phase where the command does not apply', () => {
    expect(bodyOf(' ', running)).toBeNull();
    expect(bodyOf('e', { ...running, phase: 'lobby' })).toBeNull();
    expect(bodyOf('l', running)).toBeNull();
    expect(bodyOf('c', { ...running, disaster: null })).toBeNull();
  });

  it('keep Reset behind Shift, so Rewind’s key cannot reset the show', () => {
    expect(shortcutFor({ key: 'r', shiftKey: false })?.does).toBe('Rewind');
    expect(shortcutFor({ key: 'R', shiftKey: true })?.does).toBe('Reset the show');
    expect(shortcutFor({ key: 'x', shiftKey: false })).toBeNull();
  });
});
