// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import { askHeadElf, playbookPlanner } from '../../head-elf';
import { startHost, type Host } from '../../showrunner';
import { isRejected } from '../../sim-core';
import { MissionControl } from './MissionControl';
import { useLiveScene } from './useLiveScene';
import { speechSupport, voiceError, type Recognizer, type SpeechScope } from './voice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 24 * 60;

class FakeRecognizer implements Recognizer {
  static last: FakeRecognizer | null = null;
  lang = '';
  interimResults = false;
  continuous = true;
  onresult: Recognizer['onresult'] = null;
  onerror: Recognizer['onerror'] = null;
  onend: Recognizer['onend'] = null;
  started = false;
  constructor() {
    FakeRecognizer.last = this;
  }
  start() {
    this.started = true;
  }
  stop() {
    this.started = false;
    this.onend?.();
  }
  hear(text: string) {
    this.onresult?.({ results: [{ 0: { transcript: text }, isFinal: true }] });
  }
}

describe('the capability check', () => {
  it('finds the standard or the prefixed recognizer', () => {
    expect(speechSupport({ SpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer);
    expect(speechSupport({ webkitSpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer);
  });
  it('finds none where the browser has none', () => {
    expect(speechSupport({})).toBeNull();
    expect(speechSupport({ SpeechRecognition: 'nope' })).toBeNull();
  });
  it('says what to do for every way listening can fail', () => {
    for (const code of ['not-allowed', 'no-speech', 'audio-capture', 'network', 'aborted']) {
      expect(voiceError(code)).toMatch(/type the question|Type the question/);
    }
  });
});

describe('voice input on the Head Elf panel', () => {
  let root: Root | null = null;
  let page: HTMLElement;
  let host: Host;
  const scope = globalThis as SpeechScope;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeRecognizer.last = null;
    page = document.createElement('div');
    document.body.append(page);
    host = startHost({
      content,
      seed: 7,
      storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined },
      clock: { now: () => 0, every: () => () => undefined },
      phase: 'running',
    });
    host.store.advance(2 * DAY);
    expect(isRejected(host.store.dispatch({ type: 'playDisaster', disaster: 'conveyorJam' }))).toBe(
      false,
    );
  });
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    page.remove();
    host.stop();
    vi.useRealTimers();
    delete scope.webkitSpeechRecognition;
    delete scope.SpeechRecognition;
  });

  function mount() {
    function Live() {
      return (
        <MissionControl
          scene={useLiveScene(host.store, host.shadow)}
          joinUrl="https://example.test/join"
          dispatch={() => null}
          askHeadElf={() => askHeadElf(host.store.getState(), playbookPlanner)}
        />
      );
    }
    root = createRoot(page);
    act(() => root?.render(<Live />));
    const button = (text: string) =>
      [...page.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    act(() => {
      button('Ask the Head Elf')?.click();
    });
    return button;
  }
  const box = () => page.querySelector<HTMLInputElement>('input[name="prompt"]');

  it('shows no microphone in a browser without speech recognition', () => {
    const button = mount();
    expect(box()).not.toBeNull();
    expect(button('Speak')).toBeUndefined();
    expect(button('Stop')).toBeUndefined();
  });

  it('turns "fix it" into a plan, showing the transcript before it is sent', async () => {
    scope.webkitSpeechRecognition = FakeRecognizer;
    const button = mount();
    act(() => {
      button('Speak')?.click();
    });
    const heard = FakeRecognizer.last;
    expect(heard?.started).toBe(true);
    expect(page.textContent).toContain('Listening');
    act(() => heard?.hear('fix it'));
    // Shown, not sent: no plan yet.
    expect(box()?.value).toBe('fix it');
    expect(page.querySelector('[data-testid="source-badge"]')).toBeNull();
    act(() => {
      page.querySelector<HTMLButtonElement>('.np-head__ask button[type="submit"]')?.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(page.querySelector('[data-testid="source-badge"]')).not.toBeNull();
  });

  it('lets the transcript be changed before Ask, and stops listening on Stop', () => {
    scope.SpeechRecognition = FakeRecognizer;
    const button = mount();
    act(() => {
      button('Speak')?.click();
    });
    act(() => FakeRecognizer.last?.hear('what is our biggest risk'));
    expect(box()?.value).toBe('what is our biggest risk');
    act(() => {
      button('Stop')?.click();
    });
    expect(FakeRecognizer.last?.started).toBe(false);
    expect(button('Speak')).toBeDefined();
  });

  it('says so when the microphone is blocked, and leaves the keyboard working', () => {
    scope.webkitSpeechRecognition = FakeRecognizer;
    const button = mount();
    act(() => {
      button('Speak')?.click();
    });
    act(() => FakeRecognizer.last?.onerror?.({ error: 'not-allowed' }));
    act(() => FakeRecognizer.last?.stop());
    expect(page.querySelector('.np-head [role="alert"]')?.textContent).toBe(
      voiceError('not-allowed'),
    );
    expect(box()?.disabled).toBe(false);
  });
});
