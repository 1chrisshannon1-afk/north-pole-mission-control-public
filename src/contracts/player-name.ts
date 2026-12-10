import { z } from 'zod';

/** The longest name a player may keep. The room's rules cap a stored name at 40, so this stays under that. */
export const PLAYER_NAME_MAX = 24;

/**
 * A small list of words a name may not contain. It is a light filter, not a moderator: it matches
 * whole words only (so "Cassidy" and "Scunthorpe" pass), after turning common look-alike digits and
 * symbols back into letters, and it never tries to catch every spelling.
 */
const BLOCKED = new Set([
  'arse',
  'ass',
  'asshole',
  'bastard',
  'bitch',
  'bollocks',
  'bullshit',
  'cock',
  'cunt',
  'dick',
  'dickhead',
  'fag',
  'faggot',
  'fuck',
  'fucked',
  'fucker',
  'fucking',
  'hitler',
  'motherfucker',
  'nazi',
  'nigga',
  'nigger',
  'penis',
  'piss',
  'porn',
  'pussy',
  'rapist',
  'retard',
  'shit',
  'shitty',
  'slut',
  'twat',
  'vagina',
  'wank',
  'wanker',
  'whore',
]);

const LOOKALIKES: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

/** True when a word of the block list stands in the name on its own. */
export function hasBlockedWord(name: string): boolean {
  const letters = name.toLowerCase().replace(/[013457@$!]/g, (ch) => LOOKALIKES[ch] ?? ch);
  // Repeated letters ("fuuuck") count as one, so stretching a word does not slip past.
  return letters
    .split(/[^a-z]+/)
    .some((word) => BLOCKED.has(word) || BLOCKED.has(word.replace(/(.)\1+/g, '$1')));
}

/** Spaces trimmed and runs of them made one: what a player typed, as it is kept. */
export const tidyName = (typed: string): string => typed.trim().replace(/\s+/g, ' ');

/** Why a name is refused, in words for the player, or null when it may be kept. */
export function playerNameProblem(name: string): string | null {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'That name has a character we cannot show.';
  if (name.length === 0) return 'Type a name, or tap New name.';
  if (name.length > PLAYER_NAME_MAX)
    return `Keep it to ${String(PLAYER_NAME_MAX)} letters or fewer.`;
  if (hasBlockedWord(name)) return 'Pick a friendlier name.';
  return null;
}

/** A name a player keeps: tidy, one to `PLAYER_NAME_MAX` characters, and free of the blocked words. */
export const PlayerName = z
  .string()
  .refine((name) => name === tidyName(name) && playerNameProblem(name) === null, {
    error: 'not a name the room keeps',
  });
