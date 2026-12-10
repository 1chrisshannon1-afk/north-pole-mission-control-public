import type { ReactNode } from 'react';
import './fonts';
import { kitCss } from './styles';

/** The root of anything built from the kit: writes the tokens and styles, then the dark surface. */
export function KitTheme({ children }: { children: ReactNode }) {
  return (
    <div className="np-root">
      <style>{kitCss()}</style>
      {children}
    </div>
  );
}
