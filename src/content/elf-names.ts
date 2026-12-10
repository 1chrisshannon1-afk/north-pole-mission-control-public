import type { ElfNameParts } from '../contracts';

export const elfNameParts: ElfNameParts = {
  first: [
    'Jingle',
    'Tinsel',
    'Sparkle',
    'Pepper',
    'Nutmeg',
    'Twinkle',
    'Cocoa',
    'Sprinkle',
    'Bubbles',
    'Fizz',
    'Pudding',
    'Snowball',
  ],
  second: [
    'Toes',
    'Whistle',
    'Mittens',
    'Bells',
    'Pockets',
    'Buttons',
    'Socks',
    'Cookie',
    'Ribbon',
    'Sleigh',
    'Pinecone',
    'Muffin',
  ],
};

/**
 * The elf name for two picks, one word from each list. A pick wraps around the list, so any whole
 * number gives a name and the caller supplies the randomness.
 */
export function composeElfName(parts: ElfNameParts, firstPick: number, secondPick: number): string {
  const first = parts.first[wrap(firstPick, parts.first.length)];
  const second = parts.second[wrap(secondPick, parts.second.length)];
  if (first === undefined || second === undefined) throw new Error('elf name list is empty');
  return `${first} ${second}`;
}

function wrap(pick: number, length: number): number {
  return ((Math.trunc(pick) % length) + length) % length;
}
