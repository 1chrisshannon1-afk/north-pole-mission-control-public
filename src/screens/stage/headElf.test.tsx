// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import { headElfCss } from './headElfCss';
import { PLAN_BRIEF_MAX_CHARS, type HeadElfAnswer, type Plan } from '../../contracts';
import {
  askHeadElf,
  buildBrief,
  httpPlanner,
  planGain,
  playbookPlanner,
  type Planner,
} from '../../head-elf';
import { startHost, type Host } from '../../showrunner';
import { forecast, isRejected, planPlaybook } from '../../sim-core';
import {
  actionIcon,
  CHIPS,
  DECLINE_LABEL,
  describeAction,
  intentOf,
  riskAnswer,
  sourceBadge,
  sourceNote,
  UNKNOWN_QUESTION,
} from './headElfModel';
import { MissionControl, NOTE_MS } from './MissionControl';
import { refusalText, type Dispatch } from './recovery';
import { ROOM_ONLY_LABEL } from './HeadElfPanel';
import { useLiveScene } from './useLiveScene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY = 24 * 60;
const JOIN = 'https://example.test/join';

const idleClock = { now: () => 0, every: () => () => undefined };
const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
};

describe('the Head Elf model', () => {
  it('has the two chips the issue names', () => {
    expect(CHIPS.map((c) => c.label)).toEqual(['Fix it', 'What is our biggest risk?']);
  });

  it.each([
    ['Fix it', 'fix'],
    ['please help us', 'fix'],
    ['what is our biggest risk', 'risk'],
    ['tell me a joke', null],
    ['', null],
  ])('reads "%s" as %s', (text, intent) => {
    expect(intentOf(text)).toBe(intent);
  });

  it('badges a plan by its own source and nothing else', () => {
    expect(sourceBadge('ai').text).toBe('🤖 AI plan');
    expect(sourceBadge('playbook').text).toBe('📖 Backup playbook');
    expect(sourceNote('ai', null)).toBeNull();
    expect(sourceNote('playbook', null)).toContain('no AI involved');
    expect(sourceNote('playbook', 'timeout')).toContain('took too long');
    expect(sourceNote('playbook', 'unreachable')).toContain('could not be reached');
  });

  it('names the forecast’s largest shortfall, and says when there is none', () => {
    const state = { ...startHostState() };
    expect(riskAnswer(state, [])).toBe('No risk: Readiness reaches 100% if nobody acts.');
    expect(riskAnswer(state, [{ kind: 'part', part: 'paint', wishes: 12 }])).toBe(
      'Biggest risk: Paint runs short. 12 wishes will miss the sleigh.',
    );
    expect(riskAnswer(state, [{ kind: 'station', station: 'woodshop', wishes: 1 }])).toContain(
      'Woodshop',
    );
  });

  it('describes each action with the content’s names', () => {
    const state = startHostState();
    expect(describeAction(state, { type: 'reorder', part: 'wood', quantity: 40 })).toBe(
      'Order 40 Wood',
    );
    expect(describeAction(state, { type: 'repair', station: 'woodshop' })).toBe('Repair Woodshop');
  });

  it('labels the decline button "Not now" and gives each action a picture', () => {
    expect(DECLINE_LABEL).toBe('Not now');
    expect(actionIcon({ type: 'reorder', part: 'wood', quantity: 40 })).toBe('🧱');
    expect(actionIcon({ type: 'cocoaBreak', teamId: 'x' })).toBe('☕');
  });
});

function startHostState() {
  const host = startHost({
    content,
    seed: 7,
    storage: memoryStorage(),
    clock: idleClock,
    phase: 'running',
  });
  host.stop();
  return host.store.getState();
}

/** December 3, just after the wrapping conveyor jammed: something for a plan to fix. */
function jammedHostState() {
  const host = startHost({
    content,
    seed: 7,
    storage: memoryStorage(),
    clock: idleClock,
    phase: 'running',
  });
  host.stop();
  host.store.advance(2 * DAY);
  host.store.dispatch({ type: 'playDisaster', disaster: 'conveyorJam' });
  return host.store.getState();
}

describe('the Head Elf on the stage', () => {
  let root: Root | null = null;
  let page: HTMLElement;
  let host: Host;
  let sent: string[];

  beforeEach(() => {
    vi.useFakeTimers();
    page = document.createElement('div');
    document.body.append(page);
    host = startHost({
      content,
      seed: 7,
      storage: memoryStorage(),
      clock: idleClock,
      phase: 'running',
    });
    sent = [];
    // December 3, just after the wrapping conveyor jammed.
    host.store.advance(2 * DAY);
    const jam = host.store.dispatch({ type: 'playDisaster', disaster: 'conveyorJam' });
    expect(isRejected(jam)).toBe(false);
  });
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    page.remove();
    host.stop();
    vi.useRealTimers();
  });

  /** The screen on the host's own store, asking `planner` the way the stage does. */
  function mount(planner: Planner) {
    const dispatch: Dispatch = (action) => {
      sent.push(action.type);
      const result = host.store.dispatch(action);
      return isRejected(result) ? result : null;
    };
    function Live() {
      return (
        <MissionControl
          scene={useLiveScene(host.store, host.shadow)}
          joinUrl={JOIN}
          dispatch={dispatch}
          askHeadElf={() => askHeadElf(host.store.getState(), planner)}
        />
      );
    }
    root = createRoot(page);
    act(() => root?.render(<Live />));
  }

  const button = (text: string): HTMLButtonElement => {
    const found = [...page.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    if (found === undefined) throw new Error(`no button "${text}"`);
    return found;
  };
  const click = (el: HTMLElement) => {
    act(() => {
      el.click();
    });
  };
  const settle = async (ms = 10) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  const open = () => {
    click(button('Ask the Head Elf'));
  };
  const badge = () => page.querySelector('[data-testid="source-badge"]')?.textContent ?? null;
  const readinessLine = () => page.querySelector('.np-head__readiness')?.textContent ?? null;

  /** A model's plan as the service would return it: the playbook's steps, with no source. */
  const modelPlan = () => {
    const { steps, narration } = planPlaybook(host.store.getState());
    return { steps, narration };
  };
  const onlinePlanner = (body: unknown): Planner =>
    httpPlanner({
      fetch: () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 })),
    });

  it('steps aside a few seconds after the Head Elf could not answer, so it never covers the workshop', async () => {
    function Failing() {
      return (
        <MissionControl
          scene={useLiveScene(host.store, host.shadow)}
          joinUrl={JOIN}
          askHeadElf={() => Promise.reject(new Error('the service is down'))}
        />
      );
    }
    root = createRoot(page);
    act(() => root?.render(<Failing />));
    open();
    click(button('Fix it'));
    await settle();
    expect(page.textContent).toContain('The Head Elf could not answer');
    await settle(NOTE_MS + 50);
    expect(page.textContent).not.toContain('The Head Elf could not answer');
    expect(page.querySelector('.np-mc')?.getAttribute('data-asking')).toBe('false');
  });

  it('shows the cloud’s plan as advice, badged AI, and applies none of it', async () => {
    const hurt = forecast(host.store.getState()).readiness;
    const before = host.store.getState();
    mount(onlinePlanner(modelPlan()));
    open();
    click(button('Fix it'));
    await settle();

    expect(badge()).toContain('AI plan');
    expect(page.querySelectorAll('.np-head__step').length).toBeGreaterThanOrEqual(1);
    expect(page.querySelector('.np-head__source-note')).toBeNull();
    // Every action has a reason beside it.
    for (const step of page.querySelectorAll('.np-head__what')) {
      expect(step.querySelector('small')?.textContent.length ?? 0).toBeGreaterThan(0);
    }
    // The card shows Readiness now and what the plan would make it, if the room did all of it.
    expect(readinessLine()).toMatch(
      new RegExp(`^Readiness ${String(Math.round(hurt))}% → \\d+% if the room did all of it$`),
    );
    // The one button says the room has to do it, and it cannot be pressed.
    expect(button('Only the room can fix this').disabled).toBe(true);
    expect(button(ROOM_ONLY_LABEL).textContent).toContain('watch for the next disaster');
    expect(() => button('Approve')).toThrow();
    await settle(20_000);
    expect(sent).toEqual([]);
    expect(host.store.getState()).toBe(before);
  });

  it('shows display names where the model wrote ids, in the reasons and the narration', async () => {
    const { steps } = planPlaybook(host.store.getState());
    const [first, ...rest] = steps;
    if (first === undefined) throw new Error('The playbook wrote no plan.');
    mount(
      onlinePlanner({
        steps: [
          {
            action: first.action,
            reason:
              'Giving team holly a cocoa break restores their energy to fix the shortfall at station paintShop',
          },
          ...rest.map((step) => ({ ...step, reason: 'The qualityCheck is next in line.' })),
        ],
        narration: 'team holly and team nutmeg keep paintShop going!',
      }),
    );
    open();
    click(button('Fix it'));
    await settle();

    const text = page.querySelector('.np-head__card')?.textContent ?? '';
    expect(text).toContain('Giving Team Holly a cocoa break restores their energy');
    expect(text).toContain('at station Paint Shop');
    expect(text).toContain('Team Holly and Team Nutmeg keep Paint Shop going!');
    for (const id of ['paintShop', 'qualityCheck', 'team holly']) expect(text).not.toContain(id);
  });

  const key = (k: string, shiftKey = false) => {
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }),
      );
    });
  };

  it('opens the Head Elf panel on F, and no by-hand form on Shift+F: the presenter fixes nothing', () => {
    mount(onlinePlanner(modelPlan()));
    expect(page.querySelector('[aria-label="Ask the Head Elf"][role="dialog"]')).toBeNull();
    key('f');
    expect(page.querySelector('[aria-label="Ask the Head Elf"][role="dialog"]')).not.toBeNull();
    key('F', true);
    expect(page.querySelector('[aria-label="Fix it by hand"]')).toBeNull();
    expect(page.querySelector('[draggable="true"]')).toBeNull();
  });

  it('keeps the H that opened the panel out of its box, and types later ones', async () => {
    mount(onlinePlanner(modelPlan()));
    open();
    const box = page.querySelector('input[name="prompt"]') as HTMLInputElement;
    const first = new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true });
    act(() => {
      box.dispatchEvent(first);
    });
    expect(first.defaultPrevented).toBe(true);
    await settle(1000);
    const later = new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true });
    act(() => {
      box.dispatchEvent(later);
    });
    expect(later.defaultPrevented).toBe(false);
  });

  it('does the same offline, badged as the backup playbook', async () => {
    mount(playbookPlanner);
    open();
    click(button('Fix it'));
    await settle();

    expect(badge()).toContain('Backup playbook');
    expect(page.querySelector('.np-head__source-note')?.textContent).toContain(
      'built-in playbook, with no AI involved',
    );
    expect(readinessLine()).toMatch(/^Readiness \d+% → \d+% if the room did all of it$/);
    expect(sent).toEqual([]);
  });

  it.each([
    ['cannot be reached', () => Promise.reject(new Error('offline')), 'could not be reached'],
    [
      'answers with a plan that is not a plan',
      () => Promise.resolve(new Response('{"steps":[]}', { status: 200 })),
      'did not match the rules',
    ],
    [
      'is refused',
      () => Promise.resolve(new Response('{"error":"capReached"}', { status: 429 })),
      'could not be reached',
    ],
  ])('badges the playbook, and says why, when the cloud %s', async (_name, fetch, why) => {
    mount(httpPlanner({ fetch }));
    open();
    click(button('Fix it'));
    await settle();
    expect(badge()).toContain('Backup playbook');
    expect(badge()).not.toContain('AI');
    expect(page.querySelector('.np-head__source-note')?.textContent).toContain(why);
  });

  it('badges the playbook when the AI’s plan would not recover enough', async () => {
    const weak = modelPlan();
    const [first] = weak.steps;
    if (first === undefined) throw new Error('no steps');
    mount(onlinePlanner({ ...weak, steps: [first, first, first] }));
    open();
    click(button('Fix it'));
    await settle();
    expect(badge()).toContain('Backup playbook');
  });

  it('badges the playbook when the AI is too slow', async () => {
    const slow: Planner = { plan: () => new Promise(() => undefined) };
    mount(slow);
    open();
    click(button('Fix it'));
    await settle();
    expect(page.querySelector('[role="status"]')?.textContent).toContain('thinking');
    expect(badge()).toBeNull();
    // Still thinking just before the Head Elf's time is up; the playbook once it is.
    const limit = (content.tuning['planTimeoutSeconds'] ?? NaN) * 1000;
    await settle(limit - 100);
    expect(badge()).toBeNull();
    await settle(200);
    expect(badge()).toContain('Backup playbook');
    expect(page.querySelector('.np-head__source-note')?.textContent).toContain('took too long');
  });

  it('shows a thinking state until the plan arrives', async () => {
    let answer: (plan: unknown) => void = () => undefined;
    mount({ plan: () => new Promise((resolve) => (answer = resolve)) });
    open();
    click(button('Fix it'));
    await settle();
    expect(page.querySelector('.np-head__thinking')?.textContent).toContain('thinking');
    expect(button('Fix it').disabled).toBe(true);
    answer({ ...modelPlan(), source: 'ai' } satisfies Plan);
    await settle();
    expect(page.querySelector('.np-head__thinking')).toBeNull();
    expect(badge()).toContain('AI plan');
  });

  it('shows the plan as a card of actions with reasons, Readiness before and forecast after, the room-only button and Not now', async () => {
    mount(playbookPlanner);
    open();
    click(button('Fix it'));
    await settle();
    const card = page.querySelector('.np-head__card');
    expect(card).not.toBeNull();
    const steps = [...page.querySelectorAll('.np-head__step')];
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      expect(step.querySelector('strong')?.textContent).toBeTruthy();
      expect(step.querySelector('small')?.textContent).toBeTruthy();
      expect(step.querySelector('.np-head__mark')?.textContent).toBeTruthy();
    }
    expect(readinessLine()).toMatch(/^Readiness \d+% → \d+% if the room did all of it$/);
    expect(button('Only the room can fix this')).toBeDefined();
    expect(button('Not now')).toBeDefined();
    // The source badge and the fallback reason stay on the card.
    expect(badge()).toContain('Backup playbook');
    expect(card?.querySelector('.np-head__source-note')?.textContent).toContain('playbook');
  });

  it('moves the toast to the top left while the Head Elf is open, clear of Approve and Not now', () => {
    mount(playbookPlanner);
    expect(page.querySelector('.np-mc')?.getAttribute('data-asking')).toBe('false');
    open();
    expect(page.querySelector('.np-mc')?.getAttribute('data-asking')).toBe('true');
    expect(headElfCss()).toMatch(
      /\.np-mc\[data-asking='true'\] \.np-toast-region \{[^}]*bottom: auto;[^}]*right: auto/,
    );
  });

  it('puts a toast under any dialog, so it can never cover Approve, Not now or Done', () => {
    expect(headElfCss()).toMatch(
      /\.np-mc:has\(\[role='dialog'\]\) \.np-toast-region \{[^}]*z-index: 1;/,
    );
  });

  it('closes the plan card on Escape from anywhere', async () => {
    mount(playbookPlanner);
    open();
    click(button('Fix it'));
    await settle();
    expect(page.querySelector('.np-head__card')?.getAttribute('data-status')).toBe('plan');
    // Focus on the page itself, as it is after the button the presenter pressed has gone.
    act(() => {
      (document.activeElement as HTMLElement).blur();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(page.querySelector('.np-head')).toBeNull();
  });

  it('leaves the game untouched when the plan is dismissed', async () => {
    mount(playbookPlanner);
    const before = host.store.getState();
    open();
    click(button('Fix it'));
    await settle();
    expect(badge()).not.toBeNull();
    expect(() => button('Dismiss')).toThrow();
    click(button('Not now'));
    await settle(10_000);

    expect(page.querySelector('.np-head__card')).toBeNull();
    expect(sent).toEqual([]);
    expect(host.store.getState()).toBe(before);
    expect(host.store.getState().log.filter((e) => e.action.type !== 'playDisaster')).toEqual([]);
  });

  it('leaves the game untouched when a question is asked and the answer is never used', async () => {
    mount(playbookPlanner);
    const before = host.store.getState();
    open();
    click(button('What is our biggest risk?'));
    expect(page.querySelector('.np-head__note')?.textContent).toMatch(/^Biggest risk: /);
    click(button('Fix it'));
    await settle();
    click(button('Close (Esc)'));
    expect(host.store.getState()).toBe(before);
  });

  it('answers a typed question by matching it, and says what can be asked when it cannot', async () => {
    mount(playbookPlanner);
    open();
    const ask = (text: string) => {
      const input = page.querySelector<HTMLInputElement>('input[name="prompt"]');
      if (input === null) throw new Error('no prompt box');
      input.value = text;
      click(page.querySelector<HTMLButtonElement>('.np-head__ask button') as HTMLButtonElement);
      expect(input.value).toBe('');
    };
    ask('tell me a joke');
    expect(page.querySelector('.np-head__note')?.textContent).toBe(UNKNOWN_QUESTION);
    ask('what is the biggest risk');
    expect(page.querySelector('.np-head__note')?.textContent).toMatch(/^Biggest risk: /);
    ask('fix it please');
    await settle();
    expect(badge()).not.toBeNull();
    expect(sent).toEqual([]);
  });

  it('plans only while the show is running', () => {
    expect(() => planPlaybook({ ...host.store.getState(), phase: 'christmasEve' })).toThrow(
      RangeError,
    );
    mount(playbookPlanner);
    act(() => {
      host.store.setPhase('christmasEve');
    });
    open();
    expect(button('Fix it').disabled).toBe(true);
    expect(page.querySelector('.np-head__hint')?.textContent).toContain(
      'only while the show is running',
    );
  });

  it('keeps the button off where there is no Head Elf to ask', () => {
    root = createRoot(page);
    act(() =>
      root?.render(
        <MissionControl
          scene={{ ...fixtureScene(), state: host.store.getState() }}
          joinUrl={JOIN}
        />,
      ),
    );
    expect(button('Ask the Head Elf').disabled).toBe(true);
  });

  it('agrees with the engine on what each step is worth', () => {
    const state = host.store.getState();
    const plan = planPlaybook(state);
    expect(planGain(state, plan.steps)).toBeGreaterThan(0);
    expect(refusalText('x', 'repair', { rejected: true, reason: 'nothingToDo' })).toContain(
      'refused',
    );
  });
});

function fixtureScene() {
  const state = startHostState();
  return { state, readiness: 0.5, ghost: null, shortfalls: [], alerts: [] };
}

describe('the brief', () => {
  it('names stations, teams, reindeer, toys and parts by display name, with the ids kept to one key line', () => {
    const state = jammedHostState();
    const before = forecast(state);
    const brief = buildBrief(state, before, { steps: [], readiness: before.readiness });
    const [body = '', key = ''] = brief.split(/\nAction ids:/);
    const lines = brief.split('\n');
    const prose = lines
      .filter((line) => /^(Now|Shortfalls|Stations|Teams|Reindeer|Parts|Toys)/.test(line))
      .join('\n');
    expect(prose).toContain('Paint Shop');
    expect(prose).toContain('Team Holly');
    expect(prose).toContain('Quality Check');
    for (const id of ['paintShop', 'qualityCheck', 'dollsAndPlush', ' holly ']) {
      expect(prose).not.toContain(id);
    }
    expect(key).toContain('Paint Shop=paintShop');
    expect(body.length).toBeGreaterThan(0);
    expect(brief.length).toBeLessThanOrEqual(PLAN_BRIEF_MAX_CHARS);
  });
});

describe('the answer type', () => {
  it('carries the source in the plan itself', async () => {
    const state = jammedHostState();
    const answer: HeadElfAnswer = await askHeadElf(state, playbookPlanner);
    expect(answer.plan.source).toBe('playbook');
    expect(answer.fallback).toBeNull();
  });
});
