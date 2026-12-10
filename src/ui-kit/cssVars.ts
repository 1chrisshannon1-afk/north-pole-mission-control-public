import type { CSSProperties } from 'react';

/** An inline style that sets custom properties, which React's `CSSProperties` does not type. */
export function cssVars(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars;
}
