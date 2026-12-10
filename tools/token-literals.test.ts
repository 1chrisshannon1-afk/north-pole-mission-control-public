import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { tokenLiterals } from '../eslint.tokens.js';

const linter = new Linter({ configType: 'flat' });

function lint(code: string, filePath: string): string[] {
  const messages = linter.verify(
    code,
    [
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      ...tokenLiterals,
    ],
    { filename: filePath },
  );
  return messages.map((m) => `${m.ruleId ?? 'parse error'}: ${m.message}`);
}

const inKit = (code: string) => lint(code, 'src/ui-kit/probe.tsx');

describe('token literals', () => {
  it.each([
    ['a short hex colour', "export const c = '#fff';"],
    ['a long hex colour', "export const c = '#0b1426';"],
    ['an rgb colour', "export const c = 'rgb(0, 0, 0)';"],
    ['an hsl colour', "export const c = 'hsl(10 20% 30%)';"],
    ['a colour in a template', 'export const c = `border: 1px solid #abc`;'],
    ['a named colour on a colour property', "export const s = { color: 'red' };"],
    ['a named colour on a JSX fill', 'export const e = <rect fill="red" />;'],
    ['a pixel size', "export const w = '12px';"],
    ['a rem size', "export const w = '1.5rem';"],
    ['a viewport size', "export const w = '100vh';"],
    ['a time with a unit', "export const d = '240ms';"],
    ['a size inside a template', 'export const css = `a { padding: 8px; }`;'],
    ['a number in an inline style', 'export const e = <div style={{ width: 300 }} />;'],
  ])('bans %s', (_what, code) => {
    expect(inKit(code)).not.toEqual([]);
  });

  it('bans the same literals anywhere else in src', () => {
    expect(lint("export const c = '#fff';", 'src/screens/stage/probe.ts')).not.toEqual([]);
  });

  it.each([
    ['a token reference', "export const c = 'var(--np-colour-bg)';"],
    [
      'a token in a template',
      'export const css = `a { padding: ${space}; width: 100%; margin: 0; }`;',
    ],
    ['currentColor on a fill', 'export const e = <path fill="currentColor" />;'],
    ['none on a stroke', 'export const e = <path stroke="none" />;'],
    ['a custom property in a style', "export const e = <div style={{ '--x': y }} />;"],
    ['a plain word that ends in a letter s', "export const t = 'items';"],
    ['an anchor link', "export const h = '#main';"],
  ])('allows %s', (_what, code) => {
    expect(inKit(code)).toEqual([]);
  });

  it('leaves the tokens file alone', () => {
    expect(
      lint("export const c = '#fff'; export const w = '12px';", 'src/ui-kit/tokens.ts'),
    ).toEqual([]);
  });

  it('leaves test files alone', () => {
    expect(lint("export const c = '#fff';", 'src/ui-kit/probe.test.tsx')).toEqual([]);
  });
});
