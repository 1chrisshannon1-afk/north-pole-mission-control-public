// The Cloud Run entry point: starts the service on $PORT, serving the build in ./dist (or $SITE_DIR).
import { serve } from '@hono/node-server';
import { resolve } from 'node:path';
import { firebaseKeys, firebaseTokenVerifier } from './auth';
import { memoryCaps } from './caps';
import { configFromEnv, planConfigFromEnv } from './config';
import { metadataAccessToken } from './google';
import { createApp } from './index';
import { firestoreRooms } from './rooms';
import { vertexClient } from './vertex';

const siteDir = resolve(process.env['SITE_DIR'] ?? 'dist');
const port = Number(process.env['PORT'] ?? 8080);

const planConfig = planConfigFromEnv(process.env);
const accessToken = metadataAccessToken();
const plan =
  planConfig === null
    ? undefined
    : {
        verifier: firebaseTokenVerifier(planConfig.projectId, firebaseKeys()),
        rooms: firestoreRooms(planConfig.projectId, accessToken),
        caps: memoryCaps({
          perRoom: planConfig.perRoom,
          perDay: planConfig.perDay,
          now: () => Date.now(),
        }),
        model: vertexClient({
          projectId: planConfig.projectId,
          location: planConfig.location,
          model: planConfig.model,
          accessToken,
        }),
        modelName: planConfig.model,
        // Cloud Logging reads one JSON object a line, and `severity` sets the level.
        log: (entry: Record<string, unknown>) => {
          console.log(JSON.stringify({ severity: 'INFO', ...entry }));
        },
        timeoutMs: planConfig.timeoutMs,
        postShow: planConfig.postShow,
      };

const app = createApp({
  siteDir,
  config: configFromEnv(process.env),
  ...(plan === undefined ? {} : { plan }),
});
serve({ fetch: app.fetch, port }, ({ port: listening }) => {
  console.log(`north-pole service listening on ${String(listening)}, serving ${siteDir}`);
});
