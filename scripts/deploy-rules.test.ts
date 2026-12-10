import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Deploying rules changes a cloud project, so the script runs here against a stand-in for `npx` that
// logs the call. That proves what the single command asks for, not that the project accepts it.

const SCRIPT = join(import.meta.dirname, 'deploy-rules.sh');

let dir: string;
let log: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'deploy-rules-'));
  log = join(dir, 'calls.log');
  writeFileSync(log, '');
  writeFileSync(join(dir, 'npx'), '#!/usr/bin/env bash\necho "npx $*" >> "$FAKE_LOG"\n');
  chmodSync(join(dir, 'npx'), 0o755);
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function run(env: Record<string, string>) {
  return spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: { PATH: `${dir}:${process.env['PATH'] ?? ''}`, FAKE_LOG: log, ...env },
  });
}

describe('scripts/deploy-rules.sh', () => {
  it('needs PROJECT_ID, and calls nothing without it', () => {
    const res = run({});
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('PROJECT_ID');
    expect(readFileSync(log, 'utf8')).toBe('');
  });

  it('deploys only the Firestore rules, to the project named in the environment', () => {
    const res = run({ PROJECT_ID: 'my-project' });
    expect(res.status).toBe(0);
    expect(readFileSync(log, 'utf8').trim().split('\n')).toEqual([
      'npx --no-install firebase deploy --only firestore:rules --project my-project --non-interactive',
    ]);
  });

  it('keeps the project id out of the repository’s firebase files', () => {
    const root = join(import.meta.dirname, '..');
    for (const file of ['firebase.json', 'firestore.rules']) {
      expect(readFileSync(join(root, file), 'utf8')).not.toMatch(/projectId|"projects"/);
    }
    expect(readFileSync(SCRIPT, 'utf8')).not.toMatch(/--project[= ]+[a-z]/);
  });
});
