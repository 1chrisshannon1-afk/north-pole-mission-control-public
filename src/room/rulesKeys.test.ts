import { describe, expect, it } from 'vitest';
import { PublicSnapshot } from '../contracts';
import rules from '../../firestore.rules?raw';

/** The keys the snapshot rule's `hasOnly` list allows, read from the rules file itself. */
function allowedSnapshotKeys(): string[] {
  const fn = rules.slice(rules.indexOf('function validSnapshot'));
  const list = /s\.keys\(\)\.hasOnly\(\[([^\]]*)\]\)/.exec(fn)?.[1] ?? '';
  return [...list.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
}

describe('the room rules and the snapshot contract', () => {
  // Twice a field was added to the snapshot and not to the rule, and the room then refused every
  // write the phones needed (rounds, then the ending). This keeps the two in step.
  it('allows every key the snapshot contract can carry', () => {
    const allowed = allowedSnapshotKeys();
    expect(allowed.length).toBeGreaterThan(0);
    const missing = Object.keys(PublicSnapshot.shape).filter((key) => !allowed.includes(key));
    expect(missing).toEqual([]);
  });
});
