import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const cruise = path.join(root, 'node_modules/.bin/depcruise');
const config = path.join(root, '.dependency-cruiser.cjs');

function cruiseFixture(name: string) {
  const cwd = path.join(root, 'tools/fixtures/boundaries', name);
  const result = spawnSync(
    cruise,
    [
      ...['src', 'service'].filter((d) => existsSync(path.join(cwd, d))),
      '--config',
      config,
      '--no-cache',
    ],
    {
      cwd,
      encoding: 'utf8',
    },
  );
  return { status: result.status, output: result.stdout + result.stderr };
}

describe('module boundaries', () => {
  it('accepts imports the module table allows, made through index.ts', () => {
    expect(cruiseFixture('clean').status).toBe(0);
  });

  it('refuses a deep import into another module', () => {
    const { status, output } = cruiseFixture('deep-import');
    expect(status).not.toBe(0);
    expect(output).toContain('contracts-is-reached-only-through-its-index');
  });

  it('refuses an import the table does not allow', () => {
    const { status, output } = cruiseFixture('forbidden-module');
    expect(status).not.toBe(0);
    expect(output).toContain('sim-core-imports-only-what-the-table-allows');
  });

  it('refuses a deep import made with `import type`', () => {
    const { status, output } = cruiseFixture('type-only-deep-import');
    expect(status).not.toBe(0);
    expect(output).toContain('contracts-is-reached-only-through-its-index');
  });

  it('refuses an import the table does not allow, made with `import type`', () => {
    const { status, output } = cruiseFixture('type-only-forbidden-module');
    expect(status).not.toBe(0);
    expect(output).toContain('sim-core-imports-only-what-the-table-allows');
  });

  it('refuses one screen importing another', () => {
    const { status, output } = cruiseFixture('phone-to-stage');
    expect(status).not.toBe(0);
    expect(output).toContain('screens/phone-imports-only-what-the-table-allows');
  });
});
