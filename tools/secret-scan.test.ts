import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const scan = path.resolve(import.meta.dirname, 'secret-scan.sh');

// A GitHub-token-shaped string assembled at run time, so this file holds no key-shaped literal for
// the scanner to find. It is not a real credential.
const fakeKey = ['ghp', '_', 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3xY5zA7'].join('');

function scanStaged(fileContent: string) {
  const dir = mkdtempSync(path.join(tmpdir(), 'secret-scan-'));
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
    git('init', '--quiet');
    writeFileSync(path.join(dir, 'config.ts'), fileContent);
    git('add', 'config.ts');
    const result = spawnSync(scan, ['--staged'], { cwd: dir, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('secret scan', () => {
  it('refuses a staged file that holds a key', () => {
    const { status, output } = scanStaged(`export const token = '${fakeKey}';\n`);
    expect(status).toBe(1);
    expect(output).not.toContain(fakeKey);
  });

  it('passes a staged file with no secret in it', () => {
    expect(scanStaged("export const greeting = 'ho ho ho';\n").status).toBe(0);
  });
});
