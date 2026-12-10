import { SourceUrl, type PublicConfig } from '../src/contracts';

const NAMES = ['FIREBASE_API_KEY', 'FIREBASE_AUTH_DOMAIN', 'FIREBASE_PROJECT_ID'] as const;

/**
 * The deployment's public configuration, from the environment. No names set means no cloud project
 * (the screens then say they are offline). Some set and some missing is a mistake in the deploy, so
 * it stops the service starting rather than serving a configuration that cannot sign anyone in.
 */
export function configFromEnv(env: Record<string, string | undefined>): PublicConfig {
  return { ...firebaseFromEnv(env), sourceUrl: sourceUrlFromEnv(env) };
}

/** `SOURCE_URL`: unset or empty means no link in the finale; a value that is not an https address stops the service starting. */
function sourceUrlFromEnv(env: Record<string, string | undefined>): string | null {
  const raw = env['SOURCE_URL'] ?? '';
  if (raw === '') return null;
  const parsed = SourceUrl.safeParse(raw);
  if (!parsed.success) throw new Error('SOURCE_URL is not an https address');
  return parsed.data;
}

function firebaseFromEnv(env: Record<string, string | undefined>): Pick<PublicConfig, 'firebase'> {
  const value = (name: (typeof NAMES)[number]): string => env[name] ?? '';
  const missing = NAMES.filter((name) => value(name) === '');
  if (missing.length === NAMES.length) {
    return { firebase: null };
  }
  if (missing.length > 0) {
    throw new Error(`Incomplete Firebase configuration: ${missing.join(', ')} not set`);
  }
  return {
    firebase: {
      apiKey: value('FIREBASE_API_KEY'),
      authDomain: value('FIREBASE_AUTH_DOMAIN'),
      projectId: value('FIREBASE_PROJECT_ID'),
    },
  };
}

export interface PlanConfig {
  projectId: string;
  location: string;
  model: string;
  perRoom: number;
  perDay: number;
  timeoutMs: number;
  /** After the show: no model call is made, and `POST /api/plan` answers `capReached`. */
  postShow: boolean;
}

/** The model call's limit: 3.5 seconds, inside the host's four (the content's `planTimeoutSeconds`). */
export const PLAN_TIMEOUT_MS = 3500;

const whole = (name: string, raw: string | undefined, fallback: number): number => {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1)
    throw new Error(`${name} must be a whole number of at least 1`);
  return n;
};

/** `POST_SHOW_MODE`: `on` turns the model off; unset, empty or `off` leaves it running; anything else stops the service starting. */
function postShowFromEnv(env: Record<string, string | undefined>): boolean {
  const raw = env['POST_SHOW_MODE'] ?? '';
  if (raw === '' || raw === 'off') return false;
  if (raw === 'on') return true;
  throw new Error('POST_SHOW_MODE must be on or off');
}

/**
 * What `POST /api/plan` needs, from the environment: the project (the same one the Firebase values
 * name), the model, and the caps. With no cloud project there is no plan endpoint and the host falls
 * back to the playbook. A cap that is not a positive whole number stops the service starting.
 */
export function planConfigFromEnv(env: Record<string, string | undefined>): PlanConfig | null {
  const projectId = env['FIREBASE_PROJECT_ID'] ?? '';
  if (projectId === '') return null;
  return {
    projectId,
    location: env['VERTEX_LOCATION'] || 'global',
    model: env['PLAN_MODEL'] || 'gemini-3.5-flash',
    perRoom: whole('PLAN_CAP_PER_ROOM', env['PLAN_CAP_PER_ROOM'], 20),
    perDay: whole('PLAN_CAP_PER_DAY', env['PLAN_CAP_PER_DAY'], 500),
    timeoutMs: PLAN_TIMEOUT_MS,
    postShow: postShowFromEnv(env),
  };
}
