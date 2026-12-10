/**
 * The loop's tune: the chorus of "Jingle Bells" (James Lord Pierpont, published in 1857 as "One
 * Horse Open Sleigh"), which is in the public domain. Only the notes are used, never a recording
 * or someone's arrangement of them; the notes are written out here and sounded by the synthesizer.
 */

/** Semitones above middle C for the notes the chorus uses. */
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7 } as const;
type Pitch = keyof typeof SEMITONE;

/** One note: its pitch and its length in beats (a quarter note is one beat). */
type Step = readonly [Pitch, number];

const MIDDLE_C_HERTZ = 261.63;

const hertzOf = (pitch: Pitch): number => MIDDLE_C_HERTZ * 2 ** (SEMITONE[pitch] / 12);

// Jingle bells, jingle bells, jingle all the way.
const BELLS: readonly Step[] = [
  ['E', 1],
  ['E', 1],
  ['E', 2],
  ['E', 1],
  ['E', 1],
  ['E', 2],
  // Oh what fun it is to ride in a one-horse open sleigh.
  ['E', 1],
  ['G', 1],
  ['C', 1.5],
  ['D', 0.5],
  ['E', 4],
];
const FUN: readonly Step[] = [
  ['F', 1],
  ['F', 1],
  ['F', 1.5],
  ['F', 0.5],
  ['F', 1],
  ['E', 1],
  ['E', 1],
  ['E', 0.5],
  ['E', 0.5],
];
const FIRST_END: readonly Step[] = [
  ['E', 1],
  ['D', 1],
  ['D', 1],
  ['E', 1],
  ['D', 2],
  ['G', 2],
];
const LAST_END: readonly Step[] = [
  ['G', 1],
  ['G', 1],
  ['F', 1],
  ['D', 1],
  ['C', 4],
];

/** The chorus, first time through and then again to its close. */
export const CHORUS: readonly Step[] = [
  ...BELLS,
  ...FUN,
  ...FIRST_END,
  ...BELLS,
  ...FUN,
  ...LAST_END,
];

/** A note placed in time: seconds after the loop begins. */
export interface TimedNote {
  hertz: number;
  start: number;
  length: number;
}

/** The loop's tempo, in beats a minute. */
export const TEMPO = 150;

/** The chorus laid out in seconds, with the length of one full pass (a rest of one beat closes it). */
export function loopNotes(tempo: number = TEMPO): { notes: TimedNote[]; seconds: number } {
  const beat = 60 / tempo;
  let at = 0;
  const notes = CHORUS.map(([pitch, beats]) => {
    const note = { hertz: hertzOf(pitch), start: at * beat, length: beats * beat };
    at += beats;
    return note;
  });
  return { notes, seconds: (at + 1) * beat };
}
