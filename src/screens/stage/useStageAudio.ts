import { useEffect, useState, useSyncExternalStore } from 'react';
import { createStageAudio, type AudioEnv, type AudioView, type StageAudio } from '../../audio';
import type { GameStore } from '../../showrunner';

/** The browser's own audio, storage and timers. */
export function browserAudioEnv(): AudioEnv {
  const w = globalThis as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  const audioContext = w.AudioContext ?? w.webkitAudioContext;
  return {
    ...(audioContext !== undefined ? { audioContext } : {}),
    storage: window.localStorage,
    setTimeout: (run, ms) => window.setTimeout(run, ms),
    clearTimeout: (handle) => {
      window.clearTimeout(handle as number);
    },
  };
}

/**
 * The stage's sound: made once, unlocked by the first click or key press (a browser plays nothing
 * before one), driven by the store's events, and muted with the M key. Returns what the screen shows.
 */
export function useStageAudio(
  store: GameStore,
  env: () => AudioEnv = browserAudioEnv,
): { view: AudioView; toggleMute: () => void; audio: StageAudio } {
  const [audio] = useState(() => createStageAudio(env()));
  const view = useSyncExternalStore(audio.subscribe, audio.view);

  useEffect(
    () =>
      store.onEvent((event) => {
        audio.react(event);
      }),
    [store, audio],
  );

  useEffect(() => {
    const unlock = () => {
      void audio.unlock();
    };
    const onKey = (event: KeyboardEvent) => {
      unlock();
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'm' || event.key === 'M') audio.toggleMute();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', onKey);
      audio.dispose();
    };
  }, [audio]);

  return { view, toggleMute: audio.toggleMute, audio };
}
