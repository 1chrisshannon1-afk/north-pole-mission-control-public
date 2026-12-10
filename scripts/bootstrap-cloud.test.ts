import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The script cannot be run for real in a test: it creates cloud resources. These tests run it
// against stand-ins for `gcloud` and `curl` that keep their state in a directory and log each call,
// which is enough to prove it looks before it creates, and creates nothing the second time.

const SCRIPT = join(import.meta.dirname, 'bootstrap-cloud.sh');
const REPO = join(import.meta.dirname, '..');

const FAKE_GCLOUD = `#!/usr/bin/env bash
state="$FAKE_STATE"
echo "gcloud $*" >> "$state/calls.log"
has() { [ -f "$state/$1" ]; }
case "$*" in
  "projects describe"*) has project ;;
  "projects create"*) touch "$state/project" ;;
  "billing projects describe"*) if has billing; then echo True; else echo False; fi ;;
  "billing projects link"*) touch "$state/billing" ;;
  "services enable"*) ;;
  "firestore databases describe"*) has db ;;
  "firestore databases create"*) touch "$state/db" ;;
  "firestore fields ttls list"*) if has ttl; then echo "projects/p/databases/(default)/collectionGroups/rooms/fields/expiresAt"; fi ;;
  "firestore fields ttls update"*) touch "$state/ttl" ;;
  "auth print-access-token"*) echo fake-token ;;
  "iam service-accounts describe"*) has sa ;;
  "iam service-accounts create"*) touch "$state/sa" ;;
  "projects add-iam-policy-binding"*) ;;
  "iam service-accounts keys list"*) printf '%s' "\${FAKE_KEYS:-}" ;;
  "services api-keys list"*) if has apikey; then echo "projects/1/locations/global/keys/abc"; fi ;;
  "services api-keys create"*) touch "$state/apikey" ;;
  "services api-keys update"*) ;;
  "billing budgets list"*) if has budget; then echo "billingAccounts/b/budgets/1"; fi ;;
  "billing budgets create"*) touch "$state/budget" ;;
  *) echo "fake gcloud: unexpected call: $*" >&2; exit 99 ;;
esac
`;

const FAKE_CURL = `#!/usr/bin/env bash
state="$FAKE_STATE"
out=""; method="GET"; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -X) method="$2"; shift 2 ;;
    -w|-H|-d) shift 2 ;;
    -sS) shift ;;
    *) url="$1"; shift ;;
  esac
done
echo "curl $method $url" >> "$state/calls.log"
reply() { printf '%s' "$2" > "$out"; printf '%s' "$1"; }
case "$method $url" in
  "GET "*"/admin/v2/projects/"*"/config")
    if [ ! -f "$state/authinit" ]; then reply 404 '{"error":{"message":"CONFIGURATION_NOT_FOUND"}}'
    elif [ -f "$state/anon" ]; then reply 200 '{"signIn":{"anonymous":{"enabled":true}}}'
    else reply 200 '{"signIn":{"anonymous":{}}}'; fi ;;
  "POST "*":initializeAuth") touch "$state/authinit"; reply 200 '{}' ;;
  "PATCH "*"/config?updateMask=signIn.anonymous.enabled") touch "$state/anon"; reply 200 '{}' ;;
  *) reply 500 "fake curl: unexpected call: $method $url" ;;
esac
`;

let dir: string;
let state: string;
let bin: string;

function run(env: Record<string, string> = {}) {
  const result = spawnSync('bash', [SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${process.env['PATH'] ?? ''}`,
      FAKE_STATE: state,
      PROJECT_ID: 'test-project',
      BILLING_ACCOUNT: 'AAAAAA-BBBBBB-CCCCCC',
      SITE_ORIGIN: 'https://example.test',
      ...env,
    },
  });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

function calls(): string[] {
  return readFileSync(join(state, 'calls.log'), 'utf8').split('\n').filter(Boolean);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bootstrap-cloud-'));
  state = join(dir, 'state');
  bin = join(dir, 'bin');
  mkdirSync(state);
  mkdirSync(bin);
  writeFileSync(join(state, 'calls.log'), '');
  for (const [name, body] of [
    ['gcloud', FAKE_GCLOUD],
    ['curl', FAKE_CURL],
  ] as const) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('scripts/bootstrap-cloud.sh', () => {
  it('sets everything up on a fresh project', () => {
    const { status, out } = run();
    expect(status).toBe(0);
    for (const made of [
      'created: project',
      'created: billing link',
      'created: native-mode database in us-central1',
      'created: time-to-live policy on rooms.expiresAt',
      'created: anonymous sign-in turned on',
      'created: service account',
      'created: web API key restricted to https://example.test',
      'created: budget alert of 20USD',
    ]) {
      expect(out).toContain(made);
    }
  });

  it('runs twice in a row without error, and the second run creates nothing', () => {
    expect(run().status).toBe(0);
    const firstRunCalls = calls().length;
    const second = run();
    expect(second.status).toBe(0);
    expect(second.out).not.toContain('created:');
    const secondRunCalls = calls().slice(firstRunCalls);
    const writes = secondRunCalls.filter((c) =>
      /(projects create|billing projects link|databases create|ttls update|service-accounts create|api-keys create|budgets create|^curl (POST|PATCH))/.test(
        c,
      ),
    );
    expect(writes).toEqual([]);
  });

  it('grants the service account Vertex AI, room reads and token checks, and nothing else', () => {
    run();
    const roles = calls()
      .filter((c) => c.includes('add-iam-policy-binding') && c.includes('north-pole-service@'))
      .map((c) => /--role=(\S+)/.exec(c)?.[1]);
    expect(roles).toEqual([
      'roles/aiplatform.user',
      'roles/datastore.viewer',
      'roles/firebaseauth.viewer',
    ]);
  });

  it('grants the build identity the Cloud Build builder role and no other identity anything', () => {
    run();
    const others = calls()
      .filter((c) => c.includes('add-iam-policy-binding') && !c.includes('north-pole-service@'))
      .map((c) => [/--member=(\S+)/.exec(c)?.[1], /--role=(\S+)/.exec(c)?.[1]]);
    expect(others).toHaveLength(1);
    expect(others[0]?.[0]).toMatch(/-compute@developer\.gserviceaccount\.com$/);
    expect(others[0]?.[1]).toBe('roles/cloudbuild.builds.builder');
  });

  it('restricts the web API key to the site address and to the APIs the browser uses', () => {
    run();
    const create = calls().find((c) => c.includes('api-keys create'));
    expect(create).toContain('--allowed-referrers=https://example.test/*');
    expect(create).toContain('--api-target=service=identitytoolkit.googleapis.com');
  });

  it('puts the budget alert on the project, with thresholds', () => {
    run({ BUDGET_AMOUNT: '50EUR' });
    const create = calls().find((c) => c.includes('budgets create'));
    expect(create).toContain('--budget-amount=50EUR');
    expect(create).toContain('--filter-projects=projects/test-project');
    expect(create).toContain('--threshold-rule=percent=1.0');
  });

  it('stops when the service account has a key, and names it', () => {
    const { status, err } = run({ FAKE_KEYS: 'abc123' });
    expect(status).not.toBe(0);
    expect(err).toContain('user-managed keys');
    expect(err).toContain('abc123');
  });

  it.each(['PROJECT_ID', 'BILLING_ACCOUNT', 'SITE_ORIGIN'])('refuses to run without %s', (name) => {
    const { status, err } = run({ [name]: '' });
    expect(status).not.toBe(0);
    expect(err).toContain(name);
    expect(calls()).toEqual([]);
  });

  it('refuses a site address that is not https', () => {
    const { status, err } = run({ SITE_ORIGIN: 'http://example.test' });
    expect(status).toBe(2);
    expect(err).toContain('https://');
  });

  it('says so when it cannot turn on sign-in', () => {
    // The fake answers every call it does not know with HTTP 500.
    writeFileSync(
      join(bin, 'curl'),
      FAKE_CURL.replace('"POST "*":initializeAuth")', '"POST "*":neverMatches")'),
    );
    const { status, err } = run();
    expect(status).toBe(1);
    expect(err).toContain('could not initialise sign-in (HTTP 500)');
  });
});

describe('no key, no project id', () => {
  const script = readFileSync(SCRIPT, 'utf8');
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);

  it('the script never creates or reads a service-account key', () => {
    expect(script).not.toMatch(/service-accounts keys (create|upload)/);
    expect(script).not.toContain('GOOGLE_APPLICATION_CREDENTIALS');
    expect(script).not.toMatch(/--key-file|--impersonate/);
  });

  it('no tracked file holds a key', () => {
    const marker = new RegExp(
      [
        'BEGIN (RSA |EC )?PRIV' + 'ATE KEY',
        '"private_' + 'key"',
        '"type":\\s*"service_' + 'account"',
      ].join('|'),
    );
    const offenders = tracked.filter(
      (f) => !f.endsWith('.png') && marker.test(readFileSync(join(REPO, f), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });

  it('the script names the project only through PROJECT_ID', () => {
    const literal = script
      .split('\n')
      .filter(
        (l) => /--(billing-)?project=/.test(l) && !/--(billing-)?project="\$PROJECT_ID"/.test(l),
      );
    expect(literal).toEqual([]);
  });

  it('no tracked file pins a project', () => {
    expect(tracked.filter((f) => /(^|\/)\.firebaserc$/.test(f))).toEqual([]);
  });
});
