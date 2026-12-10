import type { ReactNode } from 'react';
import { Button } from './Button';
import type { Tone } from './tokens';

/** A short message that stays until the host dismisses it. Warnings and errors interrupt readers. */
export function Toast({
  title,
  tone = 'neutral',
  onDismiss,
  dismissLabel = 'Dismiss',
  children,
}: {
  title?: string;
  tone?: Tone;
  onDismiss?: () => void;
  dismissLabel?: string;
  children: ReactNode;
}) {
  return (
    <div
      className="np-toast"
      data-kit="toast"
      data-tone={tone}
      role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'}
    >
      {title !== undefined ? <p className="np-toast__title">{title}</p> : null}
      <p className="np-toast__body">{children}</p>
      {onDismiss !== undefined ? (
        <span className="np-toast__close">
          <Button variant="quiet" onClick={onDismiss}>
            {dismissLabel}
          </Button>
        </span>
      ) : null}
    </div>
  );
}

/** Where toasts stack, fixed to the corner of the screen. */
export function ToastRegion({ children }: { children: ReactNode }) {
  return (
    <div className="np-toast-region" data-kit="toast-region">
      {children}
    </div>
  );
}
