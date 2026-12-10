import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const script = path.resolve(import.meta.dirname, 'check-commit-msg.mjs');

function check(message: string): number | null {
  const dir = mkdtempSync(path.join(tmpdir(), 'commit-msg-'));
  try {
    const file = path.join(dir, 'COMMIT_EDITMSG');
    writeFileSync(file, message);
    return spawnSync('node', [script, file], { encoding: 'utf8' }).status;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('conventional commit check', () => {
  it.each([
    'feat(sim-core): add the forecast',
    'fix: stock never goes negative',
    'build!: drop Node 18',
    'docs(build-plan): name the model each issue is built with',
    'feat(screens/stage): add the lobby',
    'Merge branch main into issue-2',
    'feat(service): add the Hono service skeleton\n\nA body line.',
    '# a comment first\nchore: tidy',
  ])('accepts %j', (message) => {
    expect(check(message)).toBe(0);
  });

  it.each([
    'added the forecast',
    'feat add the forecast',
    'feat(sim-core) add the forecast',
    'Feat: capitalised type',
    'feature: not a listed type',
    'feat:no space',
    'feat(): empty scope',
    '',
  ])('refuses %j', (message) => {
    expect(check(message)).toBe(1);
  });
});
