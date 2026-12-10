// Test support for the room: the contract suite any adapter must pass. Not part of the module's
// interface.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Command, PublicSnapshot } from '../contracts';
import { applyCommandsOnce, newCommandId } from './ledger';
import type { Room, RoomError, RoomService } from './port';

export const snapshot = (date: number): PublicSnapshot => ({
  version: 1,
  phase: 'running',
  date,
  readiness: 50,
  ghost: 40,
  lastDisaster: null,
  wishes: [],
  playerCount: 1,
  leaderboard: [],
});

export const player = { uid: 'phone-1', elfName: 'Jingle' };

export const wish = (id = newCommandId()): Command => ({
  id,
  uid: player.uid,
  ts: 1,
  type: 'makeWish',
  payload: { toyId: 'train', cityId: 'oslo' },
});

/** Every adapter passes this suite. `make` returns a fresh service, one per test. */
export function roomContract(name: string, make: () => RoomService): void {
  describe(`room contract: ${name}`, () => {
    const open: Room[] = [];
    const track = (room: Room): Room => {
      open.push(room);
      return room;
    };
    afterEach(() => {
      for (const room of open.splice(0)) room.close();
    });

    async function pair(): Promise<{ host: Room; guest: Room }> {
      const service = make();
      const host = track(await service.create());
      const guest = track(await service.join(host.roomId));
      return { host, guest };
    }

    it('carries helpFix from a phone, with its id, and fixRound from the remote, to the host', async () => {
      const { host, guest } = await pair();
      const seen: Command[] = [];
      host.onCommand((c) => seen.push(c));
      await guest.join(player);
      const help: Command = {
        id: 'h1',
        uid: player.uid,
        ts: 2,
        type: 'helpFix',
        payload: { roundId: 'round-1', taps: 7 },
      };
      const fix: Command = {
        id: 'f1',
        uid: guest.uid,
        ts: 3,
        key: 'k',
        type: 'fixRound',
        payload: {},
      };
      await guest.send(help);
      await guest.send(fix);
      await vi.waitFor(() => {
        expect(seen).toEqual([help, fix]);
      });
    });

    it('gives the creator the host role and a joiner the guest role, in one room', async () => {
      const { host, guest } = await pair();
      expect(host.role).toBe('host');
      expect(guest.role).toBe('guest');
      expect(host.uid).not.toBe('');
      expect(guest.uid).not.toBe('');
      expect(guest.roomId).toBe(host.roomId);
    });

    it('lets a phone that reopens announce itself again, without error', async () => {
      const { guest } = await pair();
      await guest.join(player);
      await expect(guest.join(player)).resolves.toBeUndefined();
    });

    it('carries a command from a guest to the host', async () => {
      const { host, guest } = await pair();
      const seen: Command[] = [];
      host.onCommand((c) => seen.push(c));
      const command = wish();
      await guest.join(player);
      await guest.send(command);
      await vi.waitFor(() => {
        expect(seen).toEqual([command]);
      });
    });

    it('tells the host when a player joins', async () => {
      const { host, guest } = await pair();
      const seen: unknown[] = [];
      host.onPlayer((p) => seen.push(p));
      await guest.join(player);
      await vi.waitFor(() => {
        expect(seen).toEqual([player]);
      });
    });

    it('carries a published snapshot to every guest (a snapshot is state, so a repeat is harmless)', async () => {
      const service = make();
      const host = track(await service.create());
      const one = track(await service.join(host.roomId));
      const two = track(await service.join(host.roomId));
      const a: PublicSnapshot[] = [];
      const b: PublicSnapshot[] = [];
      one.onSnapshot((s) => a.push(s));
      two.onSnapshot((s) => b.push(s));
      await host.publish(snapshot(3));
      await vi.waitFor(() => {
        expect(a.at(-1)).toEqual(snapshot(3));
        expect(b.at(-1)).toEqual(snapshot(3));
      });
    });

    it('gives a guest that subscribes late the latest snapshot', async () => {
      const { host, guest } = await pair();
      await host.publish(snapshot(1));
      await host.publish(snapshot(2));
      const seen: PublicSnapshot[] = [];
      guest.onSnapshot((s) => seen.push(s));
      await vi.waitFor(() => {
        expect(seen.at(-1)).toEqual(snapshot(2));
      });
    });

    it('stops delivering after unsubscribe', async () => {
      const { host, guest } = await pair();
      const seen: Command[] = [];
      const off = host.onCommand((c) => seen.push(c));
      off();
      const later: Command[] = [];
      host.onCommand((c) => later.push(c));
      await guest.join(player);
      await guest.send(wish());
      await vi.waitFor(() => {
        expect(later).toHaveLength(1);
      });
      expect(seen).toEqual([]);
    });

    it('lets only the host publish, and says so', async () => {
      const { guest } = await pair();
      const errors: RoomError[] = [];
      guest.onError((e) => errors.push(e));
      await expect(guest.publish(snapshot(1))).rejects.toThrow();
      expect(errors.map((e) => e.reason)).toEqual(['not-host']);
    });

    it('refuses a command that does not match the contract', async () => {
      const { guest } = await pair();
      await expect(guest.send({ ...wish(), type: 'nope' } as unknown as Command)).rejects.toThrow();
    });

    it('keeps rooms apart', async () => {
      const service = make();
      const first = track(await service.create());
      const second = track(await service.create());
      expect(second.roomId).not.toBe(first.roomId);
      const seen: Command[] = [];
      second.onCommand((c) => seen.push(c));
      const guest = track(await service.join(first.roomId));
      const heard: Command[] = [];
      first.onCommand((c) => heard.push(c));
      await guest.join(player);
      await guest.send(wish());
      await vi.waitFor(() => {
        expect(heard).toHaveLength(1);
      });
      expect(seen).toEqual([]);
    });

    it('applies a command delivered twice once, through the host ledger', async () => {
      const { host, guest } = await pair();
      const raw: Command[] = [];
      const applied: Command[] = [];
      host.onCommand((c) => raw.push(c));
      applyCommandsOnce(host, (c) => applied.push(c));
      const command = wish('same-id');
      await guest.join(player);
      await guest.send(command);
      await guest.send(command);
      await guest.send(wish('other-id'));
      await vi.waitFor(() => {
        expect(raw).toHaveLength(3);
      });
      expect(applied.map((c) => c.id)).toEqual(['same-id', 'other-id']);
    });
  });
}
