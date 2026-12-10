import type { Command } from '../../contracts';

/**
 * The remote's commands that the showrunner hands to the screen (the Head Elf, rewind, sound, reset),
 * whichever way they arrived: a phone through the room, or a key on this laptop.
 */
export interface CommandFeed {
  emit(command: Command): void;
  subscribe(handler: (command: Command) => void): () => void;
}

export function createCommandFeed(): CommandFeed {
  const handlers = new Set<(command: Command) => void>();
  return {
    emit(command) {
      for (const handler of [...handlers]) handler(command);
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
  };
}
