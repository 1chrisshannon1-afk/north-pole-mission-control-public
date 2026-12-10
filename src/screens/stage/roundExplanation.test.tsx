// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { content } from '../../content';
import type { GameState } from '../../contracts';
import { NoHostCredentials, scriptedLine, type Explainer } from '../../head-elf';
import { createGame } from '../../sim-core';
import { ExplanationLine } from './ExplanationLine';
import { useRoundExplanation } from './useRoundExplanation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calm = createGame(content, 1);
const open: GameState = {
  ...calm,
  round: {
    id: 'r1',
    disaster: 'blizzard',
    openedAt: 0,
    taps: 0,
    tapTarget: 10,
    deadline: 12000,
    phase: 'helping',
  },
};

function Probe({ state, explainer }: { state: GameState; explainer: Explainer | undefined }) {
  const view = useRoundExplanation(state, 0.7, explainer);
  return view === null ? <p data-none /> : <ExplanationLine view={view} />;
}

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  host.remove();
});

const flush = () =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

describe('the round explanation line', () => {
  it('shows nothing while no round is open', () => {
    act(() => {
      root.render(<Probe state={calm} explainer={undefined} />);
    });
    expect(host.querySelector('[data-none]')).not.toBeNull();
  });

  it('shows the scripted line the moment a round opens, badged scripted, and says there is no host sign-in', () => {
    act(() => {
      root.render(<Probe state={open} explainer={undefined} />);
    });
    expect(host.textContent).toContain(scriptedLine(open, 'blizzard'));
    expect(host.textContent).toContain('scripted');
    expect(host.textContent).toContain('No host sign-in');
  });

  it('replaces the script with the AI line, badged AI, when it answers', async () => {
    const line = 'Snow blocks the Woodshop, so digging it out restarts the toys.';
    act(() => {
      root.render(<Probe state={open} explainer={() => Promise.resolve({ line, source: 'ai' })} />);
    });
    expect(host.textContent).toContain(scriptedLine(open, 'blizzard'));
    await flush();
    expect(host.textContent).toContain(line);
    expect(host.querySelector('[data-source]')?.getAttribute('data-source')).toBe('ai');
    expect(host.textContent).toContain('AI');
  });

  it('keeps the script when the AI fails', async () => {
    act(() => {
      root.render(<Probe state={open} explainer={() => Promise.reject(new NoHostCredentials())} />);
    });
    await flush();
    expect(host.textContent).toContain(scriptedLine(open, 'blizzard'));
    expect(host.querySelector('[data-source]')?.getAttribute('data-source')).toBe('scripted');
  });
});
