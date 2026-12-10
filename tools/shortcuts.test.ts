import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GROUPS } from '../src/screens/remote/model';
import {
  SHORTCUTS,
  shortcutFor,
  STAGE_KEYS,
  type ShortcutContext,
} from '../src/screens/stage/shortcuts';

const running: ShortcutContext = {
  phase: 'running',
  paused: false,
  disaster: 'elfFlu',
};
const bodyOf = (key: string, context: ShortcutContext = running, shift = false) =>
  shortcutFor({ key, shiftKey: shift })?.body(context);

// The remote's buttons and the stage's keys live in modules that may not import each other, so the
// test that they send the same commands lives here.
describe('the stage’s shortcuts', () => {
  it('send the commands the remote’s buttons send', () => {
    const buttons = new Map(
      GROUPS.flatMap((g) => g.controls).map((c) => [c.id, JSON.stringify(c.body)]),
    );
    const sends = (key: string, context: ShortcutContext, id: string) => {
      expect(JSON.stringify(bodyOf(key, context))).toBe(buttons.get(id));
    };
    sends('1', running, 'speed1');
    sends('2', running, 'speed10');
    sends('3', running, 'speed60');
    sends('p', running, 'pause');
    sends('p', { ...running, paused: true }, 'resume');
    sends('h', running, 'ask');
    sends('a', running, 'approve');
    sends('e', running, 'jump');
    sends('l', { ...running, phase: 'christmasEve' }, 'launch');
    sends('d', { ...running, phase: 'finale' }, 'nothing');
    sends('r', { ...running, phase: 'finale' }, 'rewind');
    sends(' ', { ...running, phase: 'lobby' }, 'start');
    sends('Enter', { ...running, phase: 'lobby' }, 'start');
    expect(JSON.stringify(bodyOf('r', running, true))).toBe(buttons.get('reset'));
    expect(bodyOf('c')).toEqual({ type: 'playDisaster', payload: { disaster: 'elfFlu' } });
  });
});

describe('the runbook', () => {
  it('lists every keyboard shortcut of the stage, with what it does', () => {
    const runbook = readFileSync(new URL('../docs/runbook.md', import.meta.url), 'utf8');
    // Prettier pads table cells, so compare rows by their trimmed cells.
    const rows = runbook
      .split('\n')
      .filter((line) => line.startsWith('|'))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim()),
      );
    for (const { keys, does } of [...SHORTCUTS, ...STAGE_KEYS]) {
      expect(rows, `${keys}: ${does}`).toContainEqual([keys, does]);
    }
  });
});
