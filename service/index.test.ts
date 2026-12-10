import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PublicConfig } from '../src/contracts';
import { createApp } from './index';

const firebase = { apiKey: 'test-key', authDomain: 'test.example', projectId: 'test-project' };
const INDEX_HTML = '<!doctype html><title>site</title><div id="root"></div>';

let siteDir: string;
beforeAll(() => {
  siteDir = mkdtempSync(join(tmpdir(), 'site-'));
  writeFileSync(join(siteDir, 'index.html'), INDEX_HTML);
  mkdirSync(join(siteDir, 'assets'));
  writeFileSync(join(siteDir, 'assets', 'app.js'), 'console.log(1)');
});
afterAll(() => {
  rmSync(siteDir, { recursive: true, force: true });
});

describe('service', () => {
  it('answers /api/health, a path Cloud Run passes through (it reserves /healthz)', async () => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      '/api/health',
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('serves the deployment configuration from /api/config, and never caches it', async () => {
    const res = await createApp({ siteDir, config: { firebase, sourceUrl: null } }).request(
      '/api/config',
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(PublicConfig.parse(await res.json())).toEqual({ firebase, sourceUrl: null });
  });

  it('says there is no cloud project, rather than omitting it, when none is configured', async () => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      '/api/config',
    );
    expect(await res.json()).toEqual({ firebase: null, sourceUrl: null });
  });

  it.each(['/stage', '/join', '/director', '/join/'])('serves the site at %s', async (path) => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      path,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toBe(INDEX_HTML);
  });

  it('serves a built asset', async () => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      '/assets/app.js',
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
  });

  it('answers 404 for a path that is not part of the site', async () => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      '/nowhere',
    );
    expect(res.status).toBe(404);
  });

  it('does not serve a file outside the site directory', async () => {
    const res = await createApp({ siteDir, config: { firebase: null, sourceUrl: null } }).request(
      '/assets/..%2f..%2fpackage.json',
    );
    expect(res.status).toBe(404);
  });

  it('says plainly that the site is not built when index.html is missing', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'empty-'));
    try {
      const res = await createApp({
        siteDir: empty,
        config: { firebase: null, sourceUrl: null },
      }).request('/join');
      expect(res.status).toBe(503);
      expect(await res.text()).toContain('npm run build');
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
