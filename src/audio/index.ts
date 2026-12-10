// audio: stage sound, the synthesized loop and effects. Imports contracts only.
export { CHORUS, loopNotes, TEMPO } from './melody';
export type { TimedNote } from './melody';
export { effectFor, effectTones } from './effects';
export type { Effect, Tone } from './effects';
export { createStageAudio, loadMuted, MUTE_KEY } from './stageAudio';
export type { AudioEnv, AudioView, MuteStore, SoundStatus, StageAudio } from './stageAudio';
