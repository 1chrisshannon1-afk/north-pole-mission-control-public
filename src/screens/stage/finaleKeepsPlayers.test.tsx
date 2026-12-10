// @vitest-environment happy-dom
import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Room } from '../../room';
import { fakeRoomService } from './fakeRoom';
import { StageScreen } from './StageScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/** One stage on the room, as the production page mounts it (strict mode included). */
function mountStage(service: ReturnType<typeof fakeRoomService>['service']) {
  const el = document.createElement('div');
  document.body.append(el);
  const root = createRoot(el);
  return {
    el,
    open: () =>
      act(async () => {
        root.render(
          <StrictMode>
            <StageScreen service={service} />
          </StrictMode>,
        );
        await vi.advanceTimersByTimeAsync(10);
      }),
    close: () => {
      act(() => {
        root.unmount();
      });
      el.remove();
    },
  };
}

/** A phone on the room joins as an elf. */
async function phoneJoins(service: ReturnType<typeof fakeRoomService>['service']) {
  const room: Room = await service.join('ABCD');
  await act(async () => {
    await room.join({ uid: room.uid, elfName: 'Sparkle Pockets' });
  });
}

describe('a stage page that is reloaded keeps the players who joined', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.clear();
  });

  it('lists a player in the lobby again when the stage page is reloaded', async () => {
    const { service } = fakeRoomService();
    let stage = mountStage(service);
    await stage.open();
    await phoneJoins(service);
    expect(stage.el.textContent).toContain('Sparkle Pockets');
    await wait(1500);
    stage.close();
    stage = mountStage(service);
    await stage.open();
    expect(stage.el.textContent).toContain('Sparkle Pockets');
    stage.close();
  });
});
