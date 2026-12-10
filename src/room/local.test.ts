import { describe, expect, it, vi } from 'vitest';
import type { Command, PublicSnapshot } from '../contracts';
import { applyCommandsOnce, createCommandLedger, newCommandId } from './ledger';
import { createLocalRoomService } from './local';
import { roomContract, snapshot, wish } from './testing';

roomContract('Local', () => createLocalRoomService());

describe('the command ledger', () => {
  it('claims an id once', () => {
    const ledger = createCommandLedger();
    expect(ledger.has('a')).toBe(false);
    expect(ledger.claim('a')).toBe(true);
    expect(ledger.claim('a')).toBe(false);
    expect(ledger.has('a')).toBe(true);
  });

  it('makes a new id each time', () => {
    expect(newCommandId()).not.toBe(newCommandId());
  });
});

describe('a stage tab and a phone tab on one machine, with no network', () => {
  it('play together: the phone joins and wishes, the stage applies it once and the phone sees the result', async () => {
    const service = createLocalRoomService();
    const stage = await service.create();
    const phone = await service.join(stage.roomId);

    const players: string[] = [];
    const applied: Command[] = [];
    stage.onPlayer((p) => players.push(p.elfName));
    applyCommandsOnce(stage, (c) => applied.push(c));
    const seen: PublicSnapshot[] = [];
    phone.onSnapshot((s) => seen.push(s));

    await phone.join({ uid: 'phone-1', elfName: 'Jingle' });
    const command = wish();
    await phone.send(command);
    await phone.send(command);
    await vi.waitFor(() => {
      expect(players).toEqual(['Jingle']);
      expect(applied).toEqual([command]);
    });

    await stage.publish({ ...snapshot(2), playerCount: 1 });
    await vi.waitFor(() => {
      expect(seen.at(-1)?.date).toBe(2);
    });

    stage.close();
    phone.close();
  });

  it('drops an unreadable message and reports it', async () => {
    const service = createLocalRoomService();
    const stage = await service.create();
    const errors: string[] = [];
    stage.onError((e) => errors.push(e.reason));
    const raw = new BroadcastChannel(`npmc-room-${stage.roomId}`);
    raw.postMessage({ kind: 'command', command: { id: 'x' } });
    await vi.waitFor(() => {
      expect(errors).toEqual(['invalid-message']);
    });
    raw.close();
    stage.close();
  });
});
