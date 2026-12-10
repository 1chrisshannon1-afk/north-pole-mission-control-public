// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent } from '../contracts';
import { FxLayer, type PaletteSource, type Subscribe } from './FxLayer';
import { TAKEOVER_MS } from './model';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const palette: PaletteSource = {
  snow: 'white',
  flash: 'red',
  tag: 'grey',
  tagText: 'black',
  confetti: ['green'],
};

let page: HTMLElement;
let root: Root;
/** happy-dom gives a canvas no context; this one accepts every call and draws nothing. */
const quietContext = new Proxy(
  {},
  { get: () => () => undefined, set: () => true },
) as unknown as CanvasRenderingContext2D;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(quietContext);
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  page.remove();
  vi.restoreAllMocks();
});

const button = (text: string): HTMLButtonElement => {
  const found = [...page.querySelectorAll('button')].find((b) => b.textContent.includes(text));
  if (found === undefined) throw new Error(`no button "${text}"`);
  return found;
};

const mount = (subscribe: Subscribe = () => () => undefined) => {
  act(() => {
    root.render(
      <FxLayer subscribe={subscribe} palette={palette}>
        <p>the stage</p>
      </FxLayer>,
    );
  });
};

describe('the effects layer', () => {
  it('shows the stage, a canvas over it, and the two switches', () => {
    mount();
    expect(page.textContent).toContain('the stage');
    expect(page.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true');
    expect(button('Effects').getAttribute('aria-pressed')).toBe('true');
    expect(button('Low power').getAttribute('aria-pressed')).toBe('false');
  });

  it('listens for events while mounted and stops when it leaves', () => {
    const listeners = new Set<(event: GameEvent) => void>();
    const stop = vi.fn();
    mount((listener) => {
      listeners.add(listener);
      return () => {
        stop();
        listeners.delete(listener);
      };
    });
    expect(listeners.size).toBe(1);
    act(() => {
      root.unmount();
    });
    expect(stop).toHaveBeenCalled();
    expect(listeners.size).toBe(0);
    root = createRoot(page);
  });

  it('says so when effects are off', () => {
    mount();
    act(() => {
      button('Effects').click();
    });
    expect(button('Effects').getAttribute('aria-pressed')).toBe('false');
    expect(page.querySelector('[role=status]')?.textContent).toBe('Effects are off.');
  });

  it('says so when reduced motion holds the effects back', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: true,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    mount();
    expect(page.querySelector('[role=status]')?.textContent).toContain('Reduced motion');
  });

  it('says so when the browser cannot draw', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    mount();
    expect(page.querySelector('[role=status]')?.textContent).toContain('cannot draw');
  });
});

describe('the disaster takeover', () => {
  let emit: (event: GameEvent) => void = () => undefined;
  const subscribe: Subscribe = (listener) => {
    emit = listener;
    return () => undefined;
  };
  const describeTakeover = (disaster: string, by: string | null) => ({
    headline: `${disaster.toUpperCase()}!`,
    line: `${disaster} happened`,
    by,
  });
  const mascot = (variant: string, running: boolean) => (
    <i data-mascot={variant} data-running={running} />
  );
  const takeover = () => page.querySelector('[data-fx="takeover"]');
  const struck = (disaster: 'blizzard' | 'elfFlu', by?: string): GameEvent =>
    by === undefined
      ? { type: 'disasterStruck', disaster }
      : { type: 'disasterStruck', disaster, by };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
      setTimeout(() => {
        frame(performance.now());
      }, 16),
    );
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      clearTimeout(id);
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const mountTakeover = () => {
    act(() => {
      root.render(
        <FxLayer
          subscribe={subscribe}
          palette={palette}
          describeTakeover={describeTakeover}
          mascot={mascot}
        >
          <p>the stage</p>
        </FxLayer>,
      );
    });
  };
  const run = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };
  const fire = (event: GameEvent) => {
    act(() => {
      emit(event);
    });
    run(50);
  };

  it('shows nothing until a disaster, then the name, what happened and who played it', () => {
    mountTakeover();
    expect(takeover()).toBeNull();
    fire(struck('blizzard', 'Twinkle'));
    expect(takeover()?.getAttribute('role')).toBe('alert');
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    expect(takeover()?.querySelector('[data-fx="line"]')?.textContent).toBe('blizzard happened');
    expect(takeover()?.querySelector('[data-fx="by"]')?.textContent).toBe('📱 played by Twinkle');
    expect(page.textContent).toContain('the stage');
  });

  it('names no one when no phone played it', () => {
    mountTakeover();
    fire(struck('blizzard'));
    expect(takeover()?.querySelector('[data-fx="by"]')).toBeNull();
  });

  it('counts down and clears by itself after about three seconds', () => {
    mountTakeover();
    fire(struck('blizzard'));
    expect(takeover()?.querySelector('.np-fx__count')?.textContent).toBe('3');
    run(1_100);
    expect(takeover()?.querySelector('.np-fx__count')?.textContent).toBe('2');
    run(TAKEOVER_MS - 1_400);
    expect(takeover()).not.toBeNull();
    run(400);
    expect(takeover()).toBeNull();
  });

  it('queues a second disaster behind the first instead of overlapping it', () => {
    mountTakeover();
    fire(struck('blizzard'));
    fire(struck('elfFlu'));
    expect(page.querySelectorAll('[data-fx="takeover"]')).toHaveLength(1);
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    run(TAKEOVER_MS);
    expect(page.querySelectorAll('[data-fx="takeover"]')).toHaveLength(1);
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('ELFFLU!');
    run(TAKEOVER_MS);
    expect(takeover()).toBeNull();
  });

  it('covers the whole viewport in a near-opaque red veil, with the stage still in the page behind it', () => {
    mountTakeover();
    fire(struck('blizzard'));
    const css = page.querySelector('style')?.textContent ?? '';
    const rule = /\.np-fx__takeover \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('position: fixed');
    expect(rule).toContain('inset: 0');
    expect(rule).toContain('var(--np-colour-chaosVeil)');
    // The stage sits in the page behind it, not replaced by it.
    expect(page.textContent).toContain('the stage');
  });

  it('keeps the shaken world the size of the viewport, so the stage behind the takeover is not collapsed', () => {
    mountTakeover();
    fire(struck('blizzard'));
    const css = page.querySelector('style')?.textContent ?? '';
    const rule = /\.np-fx__world \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('position: fixed');
    expect(rule).toContain('inset: 0');
  });

  it('draws its stripes from the chaos stripe colours', () => {
    mountTakeover();
    fire(struck('blizzard'));
    const css = page.querySelector('style')?.textContent ?? '';
    const stripe = /\.np-fx__stripe \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(stripe).toContain('var(--np-colour-chaosStripeLight)');
    expect(stripe).toContain('var(--np-colour-chaosStripeDark)');
    expect(stripe).not.toContain('var(--np-colour-warn)');
  });

  it('sizes the headline to its column and never breaks a word', () => {
    mountTakeover();
    fire(struck('blizzard'));
    const css = page.querySelector('style')?.textContent ?? '';
    const text = /\.np-fx__text \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const headline = /\.np-fx__headline \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(text).toContain('container-type: inline-size');
    expect(headline).toContain('var(--np-size-takeoverHeadlineFit)');
    expect(headline).toContain('overflow-wrap: normal');
    expect(headline).not.toContain('anywhere');
  });

  it('rests the snow and confetti while a dialog, such as the Head Elf’s plan card, is open', () => {
    mountTakeover();
    const css = page.querySelector('style')?.textContent ?? '';
    expect(css).toMatch(/body:has\(\[role='dialog'\]\) \.np-fx__canvas \{ visibility: hidden; \}/);
  });

  it('moves at full strength: the elf runs and little ones scatter', () => {
    mountTakeover();
    fire(struck('blizzard'));
    expect(takeover()?.getAttribute('data-motion')).toBe('true');
    expect(takeover()?.querySelector('[data-mascot="panic"]')?.getAttribute('data-running')).toBe(
      'true',
    );
    expect(takeover()?.querySelectorAll('[data-mascot="mini"]').length).toBeGreaterThan(0);
    expect(takeover()?.querySelector('.np-fx__ring-run')).not.toBeNull();
    expect(page.querySelector('.np-fx__world')?.getAttribute('data-tilt')).toBe('true');
  });

  it('with Low power still shows it, whole, without movement', () => {
    mountTakeover();
    act(() => {
      button('Low power').click();
    });
    fire(struck('blizzard', 'Twinkle'));
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    expect(takeover()?.querySelector('[data-fx="line"]')?.textContent).toBe('blizzard happened');
    expect(takeover()?.getAttribute('data-motion')).toBe('false');
    expect(takeover()?.querySelector('[data-mascot="panic"]')?.getAttribute('data-running')).toBe(
      'false',
    );
    expect(takeover()?.querySelectorAll('[data-mascot="mini"]')).toHaveLength(0);
    expect(page.querySelector('.np-fx__world')?.getAttribute('data-tilt')).toBe('false');
    expect(takeover()?.querySelector('.np-fx__count')?.textContent).toBe('3');
    run(TAKEOVER_MS + 100);
    expect(takeover()).toBeNull();
  });

  it('with reduced motion still shows it, whole, without movement', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: true,
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    mountTakeover();
    fire(struck('blizzard'));
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    expect(takeover()?.getAttribute('data-motion')).toBe('false');
    expect(takeover()?.querySelectorAll('[data-mascot="mini"]')).toHaveLength(0);
    expect(page.querySelector('.np-fx__world')?.getAttribute('data-tilt')).toBe('false');
  });

  it('with effects off still tells the room what happened, without movement', () => {
    mountTakeover();
    act(() => {
      button('Effects').click();
    });
    fire(struck('blizzard'));
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    expect(takeover()?.getAttribute('data-motion')).toBe('false');
  });

  it('shows even where the browser cannot draw on a canvas', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    mountTakeover();
    fire(struck('blizzard'));
    expect(takeover()?.querySelector('[data-fx="headline"]')?.textContent).toBe('BLIZZARD!');
    run(TAKEOVER_MS + 100);
    expect(takeover()).toBeNull();
  });
});
