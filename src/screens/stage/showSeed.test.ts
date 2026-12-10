import { describe, expect, it } from 'vitest';
import { showSeed } from './StageScreen';

describe('the seed of a new show', () => {
  it('is fresh each show, unless the address fixes it', () => {
    let n = 0;
    const fresh = () => ++n;
    expect(showSeed('', fresh)).toBe(1);
    expect(showSeed('', fresh)).toBe(2);
    expect(showSeed('?seed=1224', fresh)).toBe(1224);
    expect(showSeed('?map=flat&seed=7', fresh)).toBe(7);
  });

  it('ignores a seed that is not a positive whole number', () => {
    for (const bad of ['?seed=', '?seed=abc', '?seed=-3', '?seed=0', '?seed=1.5']) {
      expect(showSeed(bad, () => 42)).toBe(42);
    }
  });
});
