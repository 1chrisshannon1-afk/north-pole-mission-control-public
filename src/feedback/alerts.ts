import type { PhoneAlert, PublicSnapshot } from '../contracts';

const keyOf = (wishId: string, kind: PhoneAlert['kind']): string => `${wishId}:${kind}`;

/** Remembers which alerts were given, so each of a wish's two fires once however many snapshots say so. */
export interface AlertTracker {
  /**
   * The alerts this snapshot newly earns for `uid`'s wishes, in the order the snapshot lists them.
   * A wish seen wrapped earns "wrapped"; one seen delivered earns "delivered", and a wish first seen
   * already delivered does not also get a "wrapped" that is long past.
   */
  observe: (snapshot: PublicSnapshot, uid: string) => PhoneAlert[];
  /** The alerts given so far, to save and hand back to `createAlertTracker` after a reload. */
  given: () => string[];
}

/** `given` is what an earlier tracker's `given()` returned. */
export function createAlertTracker(given: Iterable<string> = []): AlertTracker {
  const seen = new Set<string>(given);
  const earn = (wishId: string, kind: PhoneAlert['kind'], out: PhoneAlert[]): void => {
    const key = keyOf(wishId, kind);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, wishId });
  };
  return {
    observe(snapshot, uid) {
      const out: PhoneAlert[] = [];
      for (const wish of snapshot.wishes) {
        if (wish.playerId !== uid) continue;
        if (wish.stage === 'wrapped') earn(wish.id, 'wrapped', out);
        if (wish.stage === 'delivered') {
          seen.add(keyOf(wish.id, 'wrapped'));
          earn(wish.id, 'delivered', out);
        }
      }
      return out;
    },
    given: () => [...seen],
  };
}
