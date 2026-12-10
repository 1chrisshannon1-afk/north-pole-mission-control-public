import type { MouseEventHandler, ReactNode } from 'react';

export const BUTTON_VARIANTS = ['primary', 'secondary', 'danger', 'quiet'] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];
export const BUTTON_SIZES = ['md', 'lg'] as const;
export type ButtonSize = (typeof BUTTON_SIZES)[number];

/** A button. `busy` blocks clicks and says so to assistive technology; `disabled` blocks them. */
export function Button({
  variant = 'primary',
  size = 'md',
  disabled = false,
  busy = false,
  type = 'button',
  onClick,
  children,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  busy?: boolean;
  /** `submit` makes the button send its form; the default is a plain button. */
  type?: 'button' | 'submit';
  onClick?: MouseEventHandler<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      className="np-button"
      data-kit="button"
      data-variant={variant}
      data-size={size}
      data-busy={busy ? 'true' : 'false'}
      disabled={disabled || busy}
      aria-busy={busy ? 'true' : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
