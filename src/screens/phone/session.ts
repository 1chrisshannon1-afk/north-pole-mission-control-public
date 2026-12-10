import { PlayerRecord } from '../../contracts';

/** The part of `localStorage` the phone uses. */
export interface PhoneStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const keyFor = (roomId: string): string => `npmc-phone-${roomId}`;

/** A random id for this phone in this room. It names no one: nothing about the player is stored. */
export function newPlayerId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * The player this phone already is in this room, so a reload, or a phone that slept and lost its
 * page, comes back as the same elf. Anything unreadable counts as no one.
 */
export function loadPlayer(storage: PhoneStorage, roomId: string): PlayerRecord | null {
  try {
    const raw = storage.getItem(keyFor(roomId));
    if (raw === null) return null;
    const parsed = PlayerRecord.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Remember the player. A storage that refuses (private mode, full) only costs the reload shortcut. */
export function savePlayer(storage: PhoneStorage, roomId: string, player: PlayerRecord): void {
  try {
    storage.setItem(keyFor(roomId), JSON.stringify(player));
  } catch {
    // The phone still plays; it just cannot resume as the same elf after a reload.
  }
}

const firedKey = (roomId: string): string => `npmc-phone-${roomId}-alerts`;
const cardKey = (roomId: string): string => `npmc-phone-${roomId}-card`;

/** The alerts this phone already gave in this room, so a reload does not give them again. */
export function loadFired(storage: PhoneStorage, roomId: string): string[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(firedKey(roomId)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFired(storage: PhoneStorage, roomId: string, fired: readonly string[]): void {
  try {
    storage.setItem(firedKey(roomId), JSON.stringify(fired));
  } catch {
    // A phone that cannot save may repeat an alert after a reload; it still gives each one now.
  }
}

/** The chaos card this phone played in this room (0, 1 or 2), or null when it has not played one. */
export function loadCard(storage: PhoneStorage, roomId: string): number | null {
  try {
    const raw = storage.getItem(cardKey(roomId));
    if (raw === null) return null;
    const card = Number(raw);
    return Number.isInteger(card) && card >= 0 ? card : null;
  } catch {
    return null;
  }
}

export function saveCard(storage: PhoneStorage, roomId: string, card: number): void {
  try {
    storage.setItem(cardKey(roomId), String(card));
  } catch {
    // The card is still spent on the stage; this phone may offer the cards again after a reload.
  }
}

const soundKey = 'npmc-phone-sound';

/** Whether this device wants sound. On unless the player turned it off; it is the device's, not a room's. */
export function loadSound(storage: PhoneStorage): boolean {
  try {
    return storage.getItem(soundKey) !== 'off';
  } catch {
    return true;
  }
}

export function saveSound(storage: PhoneStorage, on: boolean): void {
  try {
    storage.setItem(soundKey, on ? 'on' : 'off');
  } catch {
    // The switch still works this visit; it just will not be remembered.
  }
}
