/** Spend is bounded (docs/architecture.md, ground rule 11): a call takes one from each cap first. */
export interface CallCaps {
  /** True if the call may go ahead, having counted it. Throws if it cannot tell; that refuses too. */
  take(room: string): boolean;
}

export interface MemoryCapsOptions {
  perRoom: number;
  perDay: number;
  /** The clock, in epoch milliseconds; a day is a UTC day. */
  now: () => number;
}

/**
 * Counts in this instance's memory. A call is counted before it is made, so one that fails or times
 * out still counts. A cap that is not a whole number of at least one refuses every call.
 */
export function memoryCaps({ perRoom, perDay, now }: MemoryCapsOptions): CallCaps {
  const rooms = new Map<string, number>();
  let day = '';
  let today = 0;
  return {
    take(room) {
      const valid = (n: number) => Number.isInteger(n) && n >= 1;
      if (!valid(perRoom) || !valid(perDay)) return false;
      const date = new Date(now()).toISOString().slice(0, 10);
      if (date !== day) {
        day = date;
        today = 0;
      }
      const used = rooms.get(room) ?? 0;
      if (used >= perRoom || today >= perDay) return false;
      rooms.set(room, used + 1);
      today += 1;
      return true;
    },
  };
}
