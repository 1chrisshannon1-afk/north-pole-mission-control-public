import type { Command } from '../contracts';
import type { Room, Unsubscribe } from './port';

/** The host's record of every command id it has applied. */
export interface CommandLedger {
  /** True the first time an id is seen, false on every repeat. */
  claim(id: string): boolean;
  has(id: string): boolean;
}

export function createCommandLedger(): CommandLedger {
  const applied = new Set<string>();
  return {
    claim(id) {
      if (applied.has(id)) return false;
      applied.add(id);
      return true;
    },
    has: (id) => applied.has(id),
  };
}

/** A fresh id for a command. The sender stamps it, and the host's ledger keys on it. */
export function newCommandId(): string {
  return globalThis.crypto.randomUUID();
}

/** Host side: hand each command to `apply` once, however many times the room delivers it. */
export function applyCommandsOnce(
  room: Room,
  apply: (command: Command) => void,
  ledger: CommandLedger = createCommandLedger(),
): Unsubscribe {
  return room.onCommand((command) => {
    if (ledger.claim(command.id)) apply(command);
  });
}
