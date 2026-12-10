// service: the Cloud Run service (POST /api/plan, POST /api/explain, runtime config and the built site). Imports
// contracts only.
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { APP_ROUTES, EXPLAIN_PATH, PLAN_ERROR_STATUS, PublicConfig } from '../src/contracts';

import { explainHandler } from './explain';
import { planHandler, type PlanDeps } from './plan';

export { configFromEnv, planConfigFromEnv, type PlanConfig } from './config';
export { planHandler, type LogEntry, type Logger, type PlanDeps } from './plan';

export interface AppOptions {
  /** The directory the build wrote (`dist`). */
  siteDir: string;
  config: PublicConfig;
  /** What `POST /api/plan` runs on. Without it the route answers 503, `unavailable`. */
  plan?: PlanDeps;
}

/**
 * The service's HTTP app: the built site on each app route, `/api/health`, `/api/config` and
 * `POST /api/plan`.
 */
export function createApp({ siteDir, config, plan }: AppOptions): Hono {
  const app = new Hono();
  const body = PublicConfig.parse(config);

  // Not `/healthz`: Cloud Run reserves some paths ending in `z` and never passes them to the service.
  app.get('/api/health', (c) => c.json({ status: 'ok' }));

  app.get('/api/config', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json(body);
  });

  app.post('/api/plan', (c) => {
    if (plan !== undefined) return planHandler(plan)(c);
    c.header('Cache-Control', 'no-store');
    return c.json({ error: 'unavailable' }, PLAN_ERROR_STATUS.unavailable);
  });

  app.post(EXPLAIN_PATH, (c) => {
    if (plan !== undefined) return explainHandler(plan)(c);
    c.header('Cache-Control', 'no-store');
    return c.json({ error: 'unavailable' }, PLAN_ERROR_STATUS.unavailable);
  });

  const page = async (c: Context) => {
    try {
      const html = await readFile(join(siteDir, 'index.html'), 'utf8');
      c.header('Cache-Control', 'no-cache');
      return c.html(html);
    } catch {
      return c.text('The site has not been built. Run npm run build.', 503);
    }
  };
  for (const path of APP_ROUTES) {
    app.get(path, page);
    app.get(`${path}/`, page);
  }

  // serveStatic resolves a relative root from the working directory.
  app.use('*', serveStatic({ root: relative(process.cwd(), siteDir) || '.' }));
  return app;
}
