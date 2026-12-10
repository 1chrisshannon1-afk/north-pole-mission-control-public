import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Deploying creates cloud resources, so the script runs here against a stand-in for `gcloud` that
// logs each call. That proves what the single command asks for, not that Cloud Run accepts it.

const SCRIPT = join(import.meta.dirname, 'deploy.sh');

const FAKE_GCLOUD = `#!/usr/bin/env bash
echo "gcloud $*" >> "$FAKE_LOG"
case "$*" in
  "services enable"*) ;;
  "services api-keys list"*) if [ -z "\${FAKE_NO_KEY:-}" ]; then echo "projects/1/locations/global/keys/abc"; fi ;;
  "services api-keys get-key-string"*) echo "fake-web-key" ;;
  "run deploy"*) ;;
  "projects describe"*) echo "123456" ;;
  "run services describe"*) echo "https://north-pole-abcdef-uc.a.run.app" ;;
  *) echo "fake gcloud: unexpected call: $*" >&2; exit 99 ;;
esac
`;

let dir: string;
let log: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'deploy-'));
  log = join(dir, 'calls.log');
  writeFileSync(log, '');
  writeFileSync(join(dir, 'gcloud'), FAKE_GCLOUD);
  chmodSync(join(dir, 'gcloud'), 0o755);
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
const calls = () => readFileSync(log, 'utf8').trim().split('\n');

describe('scripts/deploy.sh', () => {
  it('needs PROJECT_ID', () => {
    const res = run({});
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('PROJECT_ID');
  });

  it('deploys the service north-pole to us-central1, scaling to zero, in one gcloud run deploy', () => {
    const res = run({ PROJECT_ID: 'demo-project' });
    expect(res.status, res.stderr).toBe(0);
    const deploys = calls().filter((call) => call.startsWith('gcloud run deploy'));
    expect(deploys).toHaveLength(1);
    const deploy = deploys[0] ?? '';
    expect(deploy).toContain('run deploy north-pole ');
    expect(deploy).toContain('--region=us-central1');
    expect(deploy).toContain('--min-instances=0');
    expect(deploy).toContain('--project=demo-project');
    expect(deploy).toContain(
      '--service-account=north-pole-service@demo-project.iam.gserviceaccount.com',
    );
    expect(deploy).toContain('FIREBASE_API_KEY=fake-web-key');
    expect(deploy).toContain('FIREBASE_PROJECT_ID=demo-project');
    expect(res.stdout).toContain('https://north-pole-123456.us-central1.run.app/join');
    expect(res.stdout).toContain('SITE_ORIGIN=https://north-pole-123456.us-central1.run.app');
    expect(res.stdout).not.toContain('abcdef-uc.a.run.app');
  });

  it('hands the service the link to the source only when one is given, and only an https one', () => {
    const without = run({ PROJECT_ID: 'demo-project' });
    expect(without.status, without.stderr).toBe(0);
    expect(calls().join('\n')).not.toContain('SOURCE_URL');
    writeFileSync(log, '');
    const given = run({ PROJECT_ID: 'demo-project', SOURCE_URL: 'https://code.example/repo' });
    expect(given.status, given.stderr).toBe(0);
    expect(calls().join('\n')).toContain('SOURCE_URL=https://code.example/repo');
    writeFileSync(log, '');
    const bad = run({ PROJECT_ID: 'demo-project', SOURCE_URL: 'http://code.example' });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('SOURCE_URL');
    expect(calls().some((call) => call.startsWith('gcloud run deploy'))).toBe(false);
  });

  it('turns the post-show mode on only when asked, and only with on or off', () => {
    const without = run({ PROJECT_ID: 'demo-project' });
    expect(without.status, without.stderr).toBe(0);
    expect(calls().join('\n')).not.toContain('POST_SHOW_MODE');
    for (const value of ['off', '']) {
      writeFileSync(log, '');
      const res = run({ PROJECT_ID: 'demo-project', POST_SHOW: value });
      expect(res.status, res.stderr).toBe(0);
      expect(calls().join('\n')).not.toContain('POST_SHOW_MODE');
    }
    writeFileSync(log, '');
    const on = run({ PROJECT_ID: 'demo-project', POST_SHOW: 'on' });
    expect(on.status, on.stderr).toBe(0);
    expect(calls().join('\n')).toContain('POST_SHOW_MODE=on');
    expect(on.stdout).toContain('Post-show mode: on');
    writeFileSync(log, '');
    const bad = run({ PROJECT_ID: 'demo-project', POST_SHOW: 'true' });
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('POST_SHOW');
    expect(calls().some((call) => call.startsWith('gcloud run deploy'))).toBe(false);
  });

  it('stops, and deploys nothing, when the web API key does not exist yet', () => {
    const res = run({ PROJECT_ID: 'demo-project', FAKE_NO_KEY: '1' });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('bootstrap-cloud.sh');
    expect(calls().some((call) => call.startsWith('gcloud run deploy'))).toBe(false);
  });
});
