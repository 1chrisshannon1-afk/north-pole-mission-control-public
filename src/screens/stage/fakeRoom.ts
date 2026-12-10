// Test support for the stage: a room service on an in-memory channel hub, so a stage and a phone in one
// test hear each other at once, with no browser channel and no timers. Not part of the module's interface.
import { createLocalRoomService, type RoomService } from '../../room';

/** A room service whose channels deliver synchronously, and a count of the channels still open. */
export function fakeRoomService(roomId = 'ABCD'): { service: RoomService; open: () => number } {
  const channels = new Map<string, Set<FakeChannel>>();
  let openCount = 0;

  class FakeChannel {
    onmessage: ((event: MessageEvent) => void) | null = null;
    constructor(readonly name: string) {
      openCount += 1;
      const peers = channels.get(name) ?? new Set<FakeChannel>();
      peers.add(this);
      channels.set(name, peers);
    }
    postMessage(data: unknown): void {
      for (const peer of [...(channels.get(this.name) ?? [])]) {
        if (peer !== this) peer.onmessage?.({ data } as MessageEvent);
      }
    }
    close(): void {
      if (channels.get(this.name)?.delete(this)) openCount -= 1;
    }
  }

  return {
    service: createLocalRoomService({
      newRoomId: () => roomId,
      channel: (name) => new FakeChannel(name) as unknown as BroadcastChannel,
    }),
    open: () => openCount,
  };
}
