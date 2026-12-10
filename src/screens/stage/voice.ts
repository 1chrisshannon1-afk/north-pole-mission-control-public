// Voice input for the Head Elf: the Web Speech API behind a capability check. The browser hears the
// question and hands back a transcript; the panel shows it in the prompt box, and it is matched like
// typed text and never sent or kept (ground rule 9).
import { useEffect, useRef, useState } from 'react';

/** The part of a recognition result the panel reads. */
interface SpeechResultEvent {
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
}

/** The part of the browser's `SpeechRecognition` the panel uses. */
export interface Recognizer {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type RecognizerConstructor = new () => Recognizer;

/** The window's two names for it. */
export interface SpeechScope {
  SpeechRecognition?: unknown;
  webkitSpeechRecognition?: unknown;
}

/** The recognizer the browser offers, or null: Chrome has it as `webkitSpeechRecognition`. */
export function speechSupport(
  scope: SpeechScope = globalThis as SpeechScope,
): RecognizerConstructor | null {
  const found = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return typeof found === 'function' ? (found as RecognizerConstructor) : null;
}

/** Why listening stopped without a transcript, in words for the room. */
export function voiceError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'The microphone is blocked. Allow it in the browser, or type the question.';
    case 'no-speech':
      return 'No speech heard. Press the microphone and try again, or type the question.';
    case 'audio-capture':
      return 'No microphone found. Type the question instead.';
    case 'network':
      return 'Speech recognition needs a network. Type the question instead.';
    default:
      return 'Voice input stopped. Type the question instead.';
  }
}

export type VoiceStatus = 'idle' | 'listening' | 'failed';

export interface Voice {
  status: VoiceStatus;
  /** Set when `status` is `failed`. */
  error: string | null;
  /** Starts listening, or stops if it already is. */
  toggle: () => void;
}

/**
 * Listens for one question. Each transcript, partial or final, goes to `onTranscript` so it can be
 * shown before anything is sent. Null where the browser has no speech recognition, so the panel
 * draws no microphone.
 */
export function useVoice(
  onTranscript: (text: string) => void,
  support: RecognizerConstructor | null = speechSupport(),
): Voice | null {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const live = useRef<Recognizer | null>(null);
  const heard = useRef(onTranscript);
  useEffect(() => {
    heard.current = onTranscript;
  });
  useEffect(
    () => () => {
      const going = live.current;
      live.current = null;
      if (going !== null) {
        going.onresult = going.onerror = going.onend = null;
        going.stop();
      }
    },
    [],
  );

  if (support === null) return null;

  const toggle = (): void => {
    if (live.current !== null) {
      live.current.stop();
      return;
    }
    const recognizer = new support();
    recognizer.lang = 'en-US';
    recognizer.interimResults = true;
    recognizer.continuous = false;
    recognizer.onresult = (event) => {
      const text = Array.from(event.results, (r) => r[0].transcript)
        .join(' ')
        .trim();
      if (text !== '') heard.current(text);
    };
    recognizer.onerror = (event) => {
      setError(voiceError(event.error));
      setStatus('failed');
    };
    recognizer.onend = () => {
      live.current = null;
      setStatus((now) => (now === 'failed' ? now : 'idle'));
    };
    live.current = recognizer;
    setError(null);
    setStatus('listening');
    try {
      recognizer.start();
    } catch {
      live.current = null;
      setError(voiceError('other'));
      setStatus('failed');
    }
  };

  return { status, error, toggle };
}
