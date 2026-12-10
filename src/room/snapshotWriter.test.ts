import { describe, expect, it } from 'vitest';
import { createSnapshotWriter } from './snapshotWriter';

/** A writer on a clock the test moves, over a store that records each write. */
function harness(options: { fail?: boolean } = {}) {
  let clock = 0;
  const timers: { at: number; run: () => void; id: number }[] = [];
  let nextId = 0;
  const written: string[] = [];
  const writer = createSnapshotWriter<string>({
    intervalMs: 1000,
    now: () => clock,
    setTimer: (run, ms) => {
      const id = nextId++;
      timers.push({ at: clock + ms, run, id });
      return id;
    },
    clearTimer: (id) => {
      const at = timers.findIndex((t) => t.id === id);
      if (at >= 0) timers.splice(at, 1);
    },
    write: (s) => {
      written.push(s);
      return options.fail === true ? Promise.reject(new Error('offline')) : Promise.resolve();
    },
  });
  const advance = (ms: number): void => {
    clock += ms;
    for (const due of timers.filter((t) => t.at <= clock)) {
      timers.splice(timers.indexOf(due), 1);
      due.run();
    }
  };
  return { writer, written, advance, pending: () => timers.length };
}

describe('the snapshot writer', () => {
  it('writes the first snapshot at once', async () => {
    const { writer, written } = harness();
    await writer.push('a');
    expect(written).toEqual(['a']);
  });

  it('writes nothing when the snapshot did not change', async () => {
    const { writer, written, advance } = harness();
    await writer.push('a');
    advance(5000);
    await writer.push('a');
    expect(written).toEqual(['a']);
  });

  it('writes at most once a second: changes inside the second become one write of the newest', async () => {
    const { writer, written, advance } = harness();
    await writer.push('a');
    advance(100);
    const b = writer.push('b');
    advance(100);
    const c = writer.push('c');
    expect(written).toEqual(['a']);
    advance(799);
    expect(written).toEqual(['a']);
    advance(1);
    await Promise.all([b, c]);
    expect(written).toEqual(['a', 'c']);
  });

  it('does not write a queued snapshot that changed back to what is already stored', async () => {
    const { writer, written, advance } = harness();
    await writer.push('a');
    advance(100);
    void writer.push('b');
    await writer.push('a');
    advance(1000);
    expect(written).toEqual(['a']);
  });

  it('writes straight away once a full second has passed', async () => {
    const { writer, written, advance } = harness();
    await writer.push('a');
    advance(1000);
    await writer.push('b');
    expect(written).toEqual(['a', 'b']);
  });

  it('reports a failed write to the caller, and sends the same snapshot again next time', async () => {
    const { writer, written, advance } = harness({ fail: true });
    await expect(writer.push('a')).rejects.toThrow('offline');
    advance(1000);
    await expect(writer.push('a')).rejects.toThrow('offline');
    expect(written).toEqual(['a', 'a']);
  });

  it('drops what is queued on stop, and leaves no timer behind', async () => {
    const { writer, written, advance, pending } = harness();
    await writer.push('a');
    advance(10);
    const queued = writer.push('b');
    writer.stop();
    await queued;
    expect(pending()).toBe(0);
    advance(5000);
    expect(written).toEqual(['a']);
  });
});
