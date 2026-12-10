import { describe, expect, it } from 'vitest';
import {
  hasBlockedWord,
  PLAYER_NAME_MAX,
  PlayerName,
  playerNameProblem,
  PlayerRecord,
  tidyName,
} from './index';

describe('a player name', () => {
  it('keeps a typed name, an elf name and a name with punctuation', () => {
    for (const name of ['Sam', 'Jingle Toes', "Mrs. O'Neil-Smith", 'Zoë 🎅']) {
      expect(playerNameProblem(name)).toBeNull();
      expect(PlayerName.safeParse(name).success).toBe(true);
    }
  });

  it('filters a blocked word, in capitals, with look-alike digits and symbols, or stretched out', () => {
    for (const name of ['Shit', 'FUCK you', 'sh1t', 'fucker', 'fuuuck', 'big d1ck', 'a$$hole']) {
      expect(hasBlockedWord(name)).toBe(true);
      expect(PlayerName.safeParse(name).success).toBe(false);
    }
  });

  it('matches whole words only, so an innocent name that holds a blocked one inside passes', () => {
    for (const name of ['Cassidy', 'Scunthorpe', 'Dickens', 'Bassist', 'Pennington']) {
      expect(hasBlockedWord(name)).toBe(false);
    }
  });

  it('caps the length and refuses an empty or untidy name or a control character', () => {
    expect(playerNameProblem('x'.repeat(PLAYER_NAME_MAX))).toBeNull();
    expect(playerNameProblem('x'.repeat(PLAYER_NAME_MAX + 1))).not.toBeNull();
    expect(playerNameProblem('')).not.toBeNull();
    expect(playerNameProblem('a\nb')).not.toBeNull();
    expect(PlayerName.safeParse(' Sam').success).toBe(false);
    expect(tidyName('  Sam   Bell ')).toBe('Sam Bell');
  });

  it('goes through the join record the host reads', () => {
    expect(PlayerRecord.safeParse({ uid: 'p1', elfName: 'Sam' }).success).toBe(true);
    expect(PlayerRecord.safeParse({ uid: 'p1', elfName: 'shit' }).success).toBe(false);
    expect(
      PlayerRecord.safeParse({ uid: 'p1', elfName: 'x'.repeat(PLAYER_NAME_MAX + 1) }).success,
    ).toBe(false);
  });
});
