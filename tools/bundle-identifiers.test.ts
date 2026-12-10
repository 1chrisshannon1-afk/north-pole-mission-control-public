// The built site is one artefact that runs on any deployment, so it must hold no project identifier
// (docs/architecture.md, "The service"): a browser learns them from GET /api/config instead.
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';

/** What a deployment's identifiers look like, whatever their value. */
const IDENTIFIER_SHAPES: Array<[string, RegExp]> = [
  ['a Google API key', /AIza[0-9A-Za-z_-]{35}/],
  ['a Firebase address', /\.(firebaseapp\.com|firebaseio\.com|web\.app)/],
  ['a Cloud Run address', /\.run\.app/],
  ['an App Engine address', /\.appspot\.com/],
];

/** Every way a build could have been handed a deployment's values. */
const SENTINELS: Record<string, string> = {
  PROJECT_ID: 'sentinel-project-id-7f3a',
  FIREBASE_PROJECT_ID: 'sentinel-firebase-project-7f3a',
  FIREBASE_API_KEY: 'AIzaSENTINELapikey7f3a000000000000000000',
  FIREBASE_AUTH_DOMAIN: 'sentinel-7f3a.firebaseapp.com',
  SITE_ORIGIN: 'https://sentinel-7f3a.run.app',
  VITE_PROJECT_ID: 'sentinel-vite-project-7f3a',
  VITE_FIREBASE_PROJECT_ID: 'sentinel-vite-firebase-7f3a',
  VITE_FIREBASE_API_KEY: 'AIzaSENTINELviteapikey7f3a0000000000000',
};

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** What in `text` looks like a deployment identifier, by sentinel value or by shape. */
function identifiersIn(text: string): string[] {
  const found = Object.values(SENTINELS).filter((value) => text.includes(value));
  for (const [what, shape] of IDENTIFIER_SHAPES) {
    if (shape.test(text)) found.push(what);
  }
  return found;
}

describe('the identifier scan', () => {
  it('finds each kind of identifier it is meant to refuse', () => {
    expect(identifiersIn('x = "sentinel-project-id-7f3a"')).toEqual(['sentinel-project-id-7f3a']);
    expect(identifiersIn('key: "AIza' + 'a'.repeat(35) + '"')).toEqual(['a Google API key']);
    expect(identifiersIn('https://abc.firebaseapp.com')).toEqual(['a Firebase address']);
    expect(identifiersIn('https://north-pole-1.us-central1.run.app')).toEqual([
      'a Cloud Run address',
    ]);
  });

  it('finds nothing in ordinary code', () => {
    expect(identifiersIn('const a = 1; fetch("/api/config")')).toEqual([]);
  });
});

describe('the built bundle', () => {
  let outDir: string;
  const saved = { ...process.env };

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), 'bundle-'));
    Object.assign(process.env, SENTINELS);
    await build({
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
    });
  }, 120_000);

  afterAll(() => {
    for (const [name, original] of Object.entries(saved)) {
      if (name in SENTINELS) process.env[name] = original;
    }
    for (const name of Object.keys(SENTINELS)) {
      if (!(name in saved)) Reflect.deleteProperty(process.env, name);
    }
    rmSync(outDir, { recursive: true, force: true });
  });

  it('is built, with the page and its scripts', () => {
    const files = filesUnder(outDir).map((path) => path.slice(outDir.length));
    expect(files).toContain('/index.html');
    expect(files.some((file) => file.endsWith('.js'))).toBe(true);
  });

  it('contains no project identifier, though the build was handed one', () => {
    const leaks = filesUnder(outDir).flatMap((path) =>
      identifiersIn(readFileSync(path, 'utf8')).map(
        (what) => `${path.slice(outDir.length)}: ${what}`,
      ),
    );
    expect(leaks).toEqual([]);
  });
});
