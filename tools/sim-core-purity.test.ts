import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { simCorePurity } from '../eslint.purity.js';

const linter = new Linter({ configType: 'flat' });

function lint(code: string, filePath: string): string[] {
  const messages = linter.verify(
    code,
    [{ files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } }, ...simCorePurity],
    { filename: filePath },
  );
  return messages.map((m) => `${m.ruleId ?? 'parse error'}: ${m.message}`);
}

const inSimCore = (code: string) => lint(code, 'src/sim-core/probe.ts');

describe('sim-core purity', () => {
  it.each([
    ['the clock', 'export const t = Date.now();'],
    ['a Date object', 'export const t = new Date();'],
    ['performance.now', 'export const t = performance.now();'],
    ['a timer', 'export const t = setTimeout(() => undefined, 1);'],
    ['Math.random', 'export const r = Math.random();'],
    ['fetch', "export const r = fetch('/x');"],
    ['XMLHttpRequest', 'export const r = new XMLHttpRequest();'],
    ['WebSocket', "export const r = new WebSocket('ws://x');"],
    ['the document', "export const r = document.createElement('div');"],
    ['the window', 'export const r = window.innerWidth;'],
    ['localStorage', "export const r = localStorage.getItem('k');"],
    ['globalThis.Date', 'export const t = globalThis.Date;'],
    ['a Node import', "import { readFileSync } from 'node:fs';\nexport const r = readFileSync;"],
    ['process.hrtime', 'export const t = process.hrtime();'],
    ['process.env', 'export const t = process.env;'],
    ['Intl', "export const t = new Intl.DateTimeFormat('en');"],
    ['setImmediate', 'export const t = setImmediate(() => undefined);'],
    ['queueMicrotask', 'export const t = queueMicrotask(() => undefined);'],
    ['Atomics', 'export const t = Atomics;'],
    ['a dynamic import', "export const t = import('node:fs');"],
    ['a React import', "import { useState } from 'react';\nexport const r = useState;"],
  ])('bans %s', (_what, code) => {
    expect(inSimCore(code)).not.toEqual([]);
  });

  it('allows seeded, pure code', () => {
    const code = [
      'export function next(seed: number): number {',
      '  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;',
      '}',
    ].join('\n');
    expect(inSimCore(code)).toEqual([]);
  });

  it('leaves other modules alone', () => {
    expect(lint('export const t = Date.now();', 'src/showrunner/probe.ts')).toEqual([]);
  });
});
