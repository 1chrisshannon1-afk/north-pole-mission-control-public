import { describe, expect, it } from 'vitest';
import { content } from './content';
import { createGame, endingReason, outcomeFor } from './sim-core';

describe('outcomeFor', () => {
  it('is saved at the saved line, saved just from the just line, cancelled below', () => {
    expect(outcomeFor(content, 100)).toBe('saved');
    expect(outcomeFor(content, 88)).toBe('saved');
    expect(outcomeFor(content, 87.99)).toBe('justSaved');
    expect(outcomeFor(content, 83)).toBe('justSaved');
    expect(outcomeFor(content, 82.99)).toBe('cancelled');
    expect(outcomeFor(content, 0)).toBe('cancelled');
  });
});

describe('endingReason', () => {
  const game = createGame(content, 1);
  const name = content.reindeer[0]?.name ?? '';
  const withMissing = {
    ...game,
    reindeer: game.reindeer.map((r, i) => (i === 0 ? { ...r, status: 'missing' as const } : r)),
  };

  it('names the reindeer that never came home', () => {
    expect(endingReason(withMissing, 'cancelled')).toBe(
      `${name} never came home, so the sleigh flew light.`,
    );
    expect(endingReason(withMissing, 'justSaved')).toContain('some gifts arrived late');
  });

  it('blames the fog when it was up, and the wrapping otherwise', () => {
    expect(endingReason({ ...game, fogThreat: true }, 'cancelled')).toMatch(/fog/i);
    expect(endingReason(game, 'cancelled')).toBe('Too many gifts were not wrapped in time.');
    expect(endingReason(game, 'justSaved')).toContain('arrived late');
    expect(endingReason(game, 'saved')).toMatch(/carried them all/);
  });
});
