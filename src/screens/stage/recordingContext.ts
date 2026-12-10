// Test support for the Christmas Eve map: a 2D context that records what is drawn and draws nothing,
// so a test can see which text and shapes a frame holds. Not part of the module's interface.
export interface Recorded {
  ctx: CanvasRenderingContext2D;
  /** Every call, by method name, with its arguments. */
  calls: { method: string; args: unknown[] }[];
  /** The strings drawn with fillText. */
  texts: () => string[];
}

export function recordingContext(): Recorded {
  const calls: Recorded['calls'] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({ method: key, args });
      };
    },
    set(target, key: string, value: unknown) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    calls,
    texts: () =>
      calls.filter((call) => call.method === 'fillText').map((call) => String(call.args[0])),
  };
}

const METHODS = [
  'arc',
  'beginPath',
  'clearRect',
  'closePath',
  'fill',
  'fillText',
  'lineTo',
  'moveTo',
  'stroke',
  'strokeText',
] as const;

/**
 * A 2D context that draws nothing and records nothing, so timing a frame measures the map's geometry
 * (the projection, the clipping, the path building) and not the test's own bookkeeping.
 */
export function silentContext(
  over: Partial<Record<(typeof METHODS)[number], () => void>> = {},
): CanvasRenderingContext2D {
  const nothing = (): void => undefined;
  return Object.fromEntries(
    METHODS.map((method) => [method, over[method] ?? nothing]),
  ) as unknown as CanvasRenderingContext2D;
}
