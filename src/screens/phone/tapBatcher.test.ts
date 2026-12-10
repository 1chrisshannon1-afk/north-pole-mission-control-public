import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HELP_FIX_MAX_TAPS } from '../../contracts';
import { createTapBatcher, TAP_BATCH_MS } from './tapBatcher';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const setup = (sent = true) => {
  const send = vi.fn<(round: string, taps: number) => Promise<boolean>>(() =>
    Promise.resolve(sent),
  );
  const onLost = vi.fn();
  return { send, onLost, batcher: createTapBatcher({ send, onLost }) };
};

describe('the phone’s tap batcher', () => {
  it('sends nothing until the window ends, then one send with the count', async () => {
    const { send, batcher } = setup();
    for (let i = 0; i < 5; i += 1) batcher.tap('r1');
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    expect(send.mock.calls).toEqual([['r1', 5]]);
  });

  it('sends at most one batch per window however fast the taps come', async () => {
    const { send, batcher } = setup();
    // Ten seconds of 20 taps a second is 200 taps, in at most 34 sends.
    for (let ms = 0; ms < 10_000; ms += 50) {
      batcher.tap('r1');
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(send.mock.calls.length).toBeLessThanOrEqual(Math.ceil(10_000 / TAP_BATCH_MS));
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    const total = send.mock.calls.reduce((sum, [, taps]) => sum + taps, 0);
    expect(total).toBe(200);
  });

  it('keeps every send inside the contract’s cap and spreads a bigger burst over windows', async () => {
    const { send, batcher } = setup();
    for (let i = 0; i < 45; i += 1) batcher.tap('r1');
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS * 2);
    expect(send.mock.calls.map(([, taps]) => taps)).toEqual([
      HELP_FIX_MAX_TAPS,
      HELP_FIX_MAX_TAPS,
      5,
    ]);
  });

  it('sends the old round’s taps under the old round’s id', async () => {
    const { send, batcher } = setup();
    batcher.tap('r1');
    batcher.tap('r1');
    batcher.tap('r2');
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    expect(send.mock.calls).toEqual([
      ['r1', 2],
      ['r2', 1],
    ]);
  });

  it('says so when a send is refused or throws, with the taps it carried', async () => {
    const refused = setup(false);
    refused.batcher.tap('r1');
    refused.batcher.tap('r1');
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    expect(refused.onLost).toHaveBeenCalledWith(2);

    const onLost = vi.fn();
    const batcher = createTapBatcher({ send: () => Promise.reject(new Error('gone')), onLost });
    batcher.tap('r1');
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS);
    expect(onLost).toHaveBeenCalledWith(1);
  });

  it('reports the taps still waiting when it is closed, and sends nothing after', async () => {
    const { send, onLost, batcher } = setup();
    batcher.tap('r1');
    batcher.tap('r1');
    batcher.close();
    await vi.advanceTimersByTimeAsync(TAP_BATCH_MS * 3);
    expect(onLost).toHaveBeenCalledWith(2);
    expect(send).not.toHaveBeenCalled();
  });
});
