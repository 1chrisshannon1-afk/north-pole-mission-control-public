import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

const script = path.resolve(import.meta.dirname, 'check-phone-bundle.mjs');

/** A fake build: random bytes do not compress, so a file's gzipped size is close to its size. */
function run(limit: number, sizes: Record<string, number>, omit: string[] = [], cloud = false) {
  const dist = mkdtempSync(path.join(tmpdir(), 'phone-bundle-'));
  try {
    mkdirSync(path.join(dist, '.vite'));
    mkdirSync(path.join(dist, 'assets'));
    for (const [name, size] of Object.entries(sizes)) {
      writeFileSync(path.join(dist, 'assets', name), randomBytes(size));
    }
    const chunk = (file: string, imports: string[] = []) => ({ file: `assets/${file}`, imports });
    const all = {
      'index.html': chunk('index.js', ['_shared.js']),
      '_shared.js': chunk('shared.js'),
      'src/screens/phone/index.ts': chunk('phone.js', ['index.html', '_shared.js']),
      'src/content/index.ts': chunk('content.js'),
      'src/room/index.ts': {
        ...chunk('room.js', ['_shared.js']),
        dynamicImports: cloud ? ['src/room/connect.ts'] : [],
      },
      'src/room/connect.ts': chunk('cloud.js', ['_shared.js']),
      'src/screens/stage/index.ts': chunk('stage.js', ['index.html']),
    };
    const manifest = Object.fromEntries(Object.entries(all).filter(([key]) => !omit.includes(key)));
    writeFileSync(path.join(dist, '.vite/manifest.json'), JSON.stringify(manifest));
    const result = spawnSync('node', [script, dist, String(limit)], { encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
}

const sizes = {
  'index.js': 40_000,
  'shared.js': 20_000,
  'phone.js': 10_000,
  'content.js': 5_000,
  'room.js': 5_000,
  'stage.js': 500_000,
  'cloud.js': 30_000,
};

describe('the phone bundle budget', () => {
  it('passes when what /join loads fits, and does not count the stage', () => {
    const result = run(90_000, sizes);
    expect(result.status).toBe(0);
    expect(result.output).toMatch(/within the 90 KB budget/);
  });

  it('fails when what /join loads passes the budget', () => {
    const result = run(70_000, sizes);
    expect(result.status).toBe(1);
    expect(result.output).toMatch(/over the 70 KB budget/);
  });

  it('counts a shared chunk once', () => {
    // index 40 + shared 20 + phone 10 + content 5 + room 5 = 80 KB; a double count would pass 90 KB.
    expect(run(90_000, sizes).status).toBe(0);
  });

  it('fails, rather than pass quietly, when a chunk the route loads is not in the manifest', () => {
    const result = run(1_000_000, sizes, ['src/room/index.ts']);
    expect(result.status).toBe(1);
    expect(result.output).toMatch(/no chunk "src\/room\/index\.ts"/);
  });

  it('says what the cloud room adds, without counting it in the budget', () => {
    const result = run(90_000, sizes, [], true);
    expect(result.status).toBe(0);
    expect(result.output).toMatch(/within the 90 KB budget/);
    expect(result.output).toMatch(/cloud room.*adds 30\.\d KB/);
  });

  it('says nothing of a cloud room when there is none', () => {
    expect(run(90_000, sizes).output).not.toMatch(/cloud room/);
  });
});
