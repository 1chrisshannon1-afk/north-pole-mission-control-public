import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import { EXPLAIN_LINE_MAX, DISASTER_IDS } from '../../contracts';
import { createGame } from '../../sim-core';
import {
  checkLine,
  explainRequest,
  explainRound,
  NoHostCredentials,
  scriptedLine,
} from '../../head-elf';

const state = createGame(content, 1);
const good = {
  line: 'The Woodshop is snowed in, so digging it out gets the toys moving.',
  source: 'ai',
};

describe('the scripted line', () => {
  it('exists for every disaster, in one short line', () => {
    for (const id of DISASTER_IDS) {
      const line = scriptedLine(state, id);
      expect(line.length).toBeGreaterThan(20);
      expect(line.length).toBeLessThanOrEqual(EXPLAIN_LINE_MAX);
    }
  });
});

describe('explainRequest', () => {
  it('names the disaster, the whole-percent cost and the fix label', () => {
    expect(explainRequest(state, 'blizzard', 0.964, 0.714)).toEqual({
      disaster: 'blizzard',
      name: 'Blizzard',
      from: 96,
      to: 71,
      fix: 'Dig out the Woodshop',
    });
  });
});

describe('checkLine', () => {
  it('accepts a short line that names only this fix', () => {
    expect(checkLine(state, 'blizzard', good)).toBe(good.line);
  });
  it('shows ids as display names', () => {
    const line = checkLine(state, 'blizzard', {
      line: 'paintShop waits on qualityCheck while team holly rests.',
      source: 'ai',
    });
    expect(line).toBe('Paint Shop waits on Quality Check while Team Holly rests.');
  });
  it('refuses a line that is too long, has a line break, or names another fix or action', () => {
    expect(
      checkLine(state, 'blizzard', { ...good, line: 'x'.repeat(EXPLAIN_LINE_MAX + 1) }),
    ).toBeNull();
    expect(checkLine(state, 'blizzard', { ...good, line: 'a\nb' })).toBeNull();
    expect(
      checkLine(state, 'blizzard', { ...good, line: 'Also Rush-order paint now.' }),
    ).toBeNull();
    expect(checkLine(state, 'blizzard', { ...good, line: 'Try a cocoaBreak too.' })).toBeNull();
    expect(checkLine(state, 'blizzard', 'not an explanation')).toBeNull();
  });
});

describe('explainRound', () => {
  const run = (explainer: Parameters<typeof explainRound>[4], ms = 50) =>
    explainRound(state, 'blizzard', 0.96, 0.71, explainer, ms);

  it('uses the AI line when it answers in time', async () => {
    expect(await run(() => Promise.resolve(good))).toEqual({
      line: good.line,
      source: 'ai',
      fallback: null,
    });
  });
  it('keeps the script, and says why, with no credentials, a late answer, a failure or a refused line', async () => {
    const script = scriptedLine(state, 'blizzard');
    const cases = [
      [() => Promise.reject(new NoHostCredentials()), 'noCredentials'],
      [() => new Promise(() => undefined), 'timeout'],
      [() => Promise.reject(new Error('502')), 'unreachable'],
      [() => Promise.resolve({ line: 'Use Rush-order paint.', source: 'ai' }), 'refused'],
    ] as const;
    for (const [explainer, fallback] of cases) {
      expect(await run(explainer)).toEqual({ line: script, source: 'scripted', fallback });
    }
  });
});
