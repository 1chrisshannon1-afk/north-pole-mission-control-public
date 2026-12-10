import { describe, expect, it } from 'vitest';
import type { GameState } from '../../contracts';
import { missionControlFixtures } from './fixtures';
import { stripChips, type Chip } from './selectors';

const toneOf = (chips: Chip[], id: Chip['id']): Chip | undefined => chips.find((c) => c.id === id);

describe('the strip follows the headline’s three-state rule', () => {
  const { normal, bottleneck, disaster } = missionControlFixtures;

  it('is green when all is fine', () => {
    const chips = stripChips(normal.state, normal.shortfalls, normal.readiness);
    expect(chips.every((c) => c.tone === 'good')).toBe(true);
  });

  it('shows a busy station in amber and says BUSY, never BOTTLENECK', () => {
    const chips = stripChips(bottleneck.state, bottleneck.shortfalls, bottleneck.readiness);
    expect(toneOf(chips, 'electronics')).toMatchObject({ status: 'BUSY', tone: 'warn' });
    expect(chips.some((c) => c.status.includes('BOTTLENECK'))).toBe(false);
    expect(chips.some((c) => c.tone === 'bad')).toBe(false);
  });

  it('shows a part that is low in amber and one that is OUT in red', () => {
    const low = stripChips(bottleneck.state, bottleneck.shortfalls, bottleneck.readiness);
    expect(toneOf(low, 'parts')).toMatchObject({ status: 'Electronics LOW', tone: 'warn' });
    const out: GameState = {
      ...bottleneck.state,
      inventory: { ...bottleneck.state.inventory, electronics: 0 },
    };
    expect(toneOf(stripChips(out, bottleneck.shortfalls, 0.5), 'parts')).toMatchObject({
      status: 'Electronics OUT',
      tone: 'bad',
    });
  });

  it('says what a reorder is bringing for the part that is short, until it arrives', () => {
    const coming: GameState = {
      ...bottleneck.state,
      pendingReorders: [
        { part: 'electronics', quantity: 200, arrivesAtMinute: bottleneck.state.minute + 60 },
        { part: 'electronics', quantity: 100, arrivesAtMinute: bottleneck.state.minute + 90 },
        { part: 'wood', quantity: 50, arrivesAtMinute: bottleneck.state.minute + 60 },
      ],
    };
    expect(
      toneOf(stripChips(coming, bottleneck.shortfalls, bottleneck.readiness), 'parts'),
    ).toMatchObject({ status: 'Electronics LOW · +300 coming', tone: 'warn' });
  });

  it('shows a station the disaster shut in red', () => {
    const chips = stripChips(disaster.state, disaster.shortfalls, disaster.readiness);
    expect(toneOf(chips, 'woodshop')).toMatchObject({ status: 'SHUT DOWN', tone: 'bad' });
    expect(chips.filter((c) => c.tone === 'bad')).toHaveLength(1);
  });

  it('shows a missing reindeer in red', () => {
    const state: GameState = {
      ...normal.state,
      reindeer: normal.state.reindeer.map((r, i) => (i === 0 ? { ...r, status: 'missing' } : r)),
    };
    expect(toneOf(stripChips(state, [], 0.5), 'reindeer')?.tone).toBe('bad');
  });

  it('never puts a red tile under a green ON TRACK headline', () => {
    const state: GameState = {
      ...disaster.state,
      reindeer: disaster.state.reindeer.map((r, i) => (i === 0 ? { ...r, status: 'missing' } : r)),
    };
    const chips = stripChips(state, [], 0.95);
    expect(chips.some((c) => c.tone === 'bad')).toBe(false);
    expect(toneOf(chips, 'woodshop')?.tone).toBe('warn');
  });
});
