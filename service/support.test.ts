import { SignJWT, exportJWK, generateKeyPair, createLocalJWKSet } from 'jose';
import { describe, expect, it } from 'vitest';
import { firebaseTokenVerifier } from './auth';
import { PLAN_TIMEOUT_MS, planConfigFromEnv } from './config';
import { metadataAccessToken } from './google';
import { memoryCaps } from './caps';
import { firestoreRooms } from './rooms';
import { UpstreamError, vertexClient } from './vertex';

/** The address a fetch was given, whichever form it took. */
const urlOf = (input: Parameters<typeof fetch>[0]): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('firebaseTokenVerifier', () => {
  async function setup() {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
    const keys = createLocalJWKSet({ keys: [jwk] });
    const sign = (claims: { sub?: string; iss?: string; aud?: string; exp?: string }) => {
      const jwt = new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuedAt();
      jwt.setIssuer(claims.iss ?? 'https://securetoken.google.com/demo');
      jwt.setAudience(claims.aud ?? 'demo');
      jwt.setExpirationTime(claims.exp ?? '1h');
      if (claims.sub !== undefined) jwt.setSubject(claims.sub);
      return jwt.sign(privateKey);
    };
    return { keys, sign, verifier: firebaseTokenVerifier('demo', keys) };
  }

  it('returns the uid of a valid token', async () => {
    const { verifier, sign } = await setup();
    expect(await verifier.verify(await sign({ sub: 'u1' }))).toBe('u1');
  });

  it('refuses another project, an expired token, no subject, a forged signature and junk', async () => {
    const { verifier, sign } = await setup();
    expect(await verifier.verify(await sign({ sub: 'u1', aud: 'other' }))).toBeNull();
    expect(
      await verifier.verify(await sign({ sub: 'u1', iss: 'https://securetoken.google.com/other' })),
    ).toBeNull();
    expect(await verifier.verify(await sign({ sub: 'u1', exp: '-1m' }))).toBeNull();
    expect(await verifier.verify(await sign({}))).toBeNull();
    const other = await setup();
    expect(await verifier.verify(await other.sign({ sub: 'u1' }))).toBeNull();
    expect(await verifier.verify('junk')).toBeNull();
  });
});

describe('memoryCaps', () => {
  it('counts a call before it is made and refuses past the cap', () => {
    const caps = memoryCaps({ perRoom: 2, perDay: 10, now: () => 0 });
    expect([caps.take('A'), caps.take('A'), caps.take('A'), caps.take('B')]).toEqual([
      true,
      true,
      false,
      true,
    ]);
  });

  it('refuses everything when a cap is not a positive whole number', () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(memoryCaps({ perRoom: bad, perDay: 5, now: () => 0 }).take('A')).toBe(false);
      expect(memoryCaps({ perRoom: 5, perDay: bad, now: () => 0 }).take('A')).toBe(false);
    }
  });
});

describe('planConfigFromEnv', () => {
  it('is null with no cloud project, so there is no plan endpoint', () => {
    expect(planConfigFromEnv({})).toBeNull();
  });

  it('defaults the location, model and caps, and takes each from the environment', () => {
    expect(planConfigFromEnv({ FIREBASE_PROJECT_ID: 'demo' })).toEqual({
      projectId: 'demo',
      location: 'global',
      model: 'gemini-3.5-flash',
      perRoom: 20,
      perDay: 500,
      timeoutMs: PLAN_TIMEOUT_MS,
      postShow: false,
    });
    expect(
      planConfigFromEnv({
        FIREBASE_PROJECT_ID: 'demo',
        VERTEX_LOCATION: 'europe-west1',
        PLAN_MODEL: 'm',
        PLAN_CAP_PER_ROOM: '5',
        PLAN_CAP_PER_DAY: '50',
      }),
    ).toMatchObject({ location: 'europe-west1', model: 'm', perRoom: 5, perDay: 50 });
  });

  it('reads the post-show switch: on turns the model off, unset or off leaves it running', () => {
    const mode = (POST_SHOW_MODE?: string) =>
      planConfigFromEnv({
        FIREBASE_PROJECT_ID: 'demo',
        ...(POST_SHOW_MODE === undefined ? {} : { POST_SHOW_MODE }),
      })?.postShow;
    expect(mode()).toBe(false);
    expect(mode('')).toBe(false);
    expect(mode('off')).toBe(false);
    expect(mode('on')).toBe(true);
  });

  it('stops the service starting on a post-show value it does not know, rather than guessing', () => {
    for (const bad of ['true', '1', 'ON', 'yes']) {
      expect(() => planConfigFromEnv({ FIREBASE_PROJECT_ID: 'demo', POST_SHOW_MODE: bad })).toThrow(
        'POST_SHOW_MODE',
      );
    }
  });

  it('keeps the model limit at 3.5 seconds', () => {
    expect(PLAN_TIMEOUT_MS).toBe(3500);
  });

  it('stops the service starting on a cap that is not a positive whole number', () => {
    for (const bad of ['0', '-3', '1.5', 'many']) {
      expect(() =>
        planConfigFromEnv({ FIREBASE_PROJECT_ID: 'demo', PLAN_CAP_PER_DAY: bad }),
      ).toThrow('PLAN_CAP_PER_DAY');
    }
  });
});

describe('metadataAccessToken', () => {
  it('asks the metadata server with its header, and reuses the token until it nears expiry', async () => {
    let clock = 0;
    const seen: { url: string; header: string | null }[] = [];
    const fetchFn: typeof fetch = (input, init) => {
      seen.push({ url: urlOf(input), header: new Headers(init?.headers).get('Metadata-Flavor') });
      return json({ access_token: `t${String(seen.length)}`, expires_in: 3600 });
    };
    const token = metadataAccessToken(fetchFn, () => clock);
    expect(await token()).toBe('t1');
    clock = 3000 * 1000;
    expect(await token()).toBe('t1');
    clock = 3600 * 1000;
    expect(await token()).toBe('t2');
    expect(seen[0]).toEqual({
      url: 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      header: 'Google',
    });
  });

  it('throws when the metadata server refuses', async () => {
    const token = metadataAccessToken(() => json({}, 500));
    await expect(token()).rejects.toThrow('500');
  });
});

describe('firestoreRooms', () => {
  it('reads the room document as the service and returns its host', async () => {
    let seen = { url: '', auth: '' };
    const fetchFn: typeof fetch = (input, init) => {
      seen = { url: urlOf(input), auth: new Headers(init?.headers).get('Authorization') ?? '' };
      return json({
        fields: { hostUid: { stringValue: 'u1' }, phase: { stringValue: 'running' } },
      });
    };
    const rooms = firestoreRooms('demo', () => Promise.resolve('tok'), fetchFn);
    expect(await rooms.hostOf('ABCD')).toBe('u1');
    expect(seen.url).toBe(
      'https://firestore.googleapis.com/v1/projects/demo/databases/(default)/documents/rooms/ABCD',
    );
    expect(seen.auth).toBe('Bearer tok');
  });

  it('answers null for a room that does not exist or has no host, and throws on any other failure', async () => {
    const token = () => Promise.resolve('tok');
    expect(await firestoreRooms('demo', token, () => json({}, 404)).hostOf('X')).toBeNull();
    expect(await firestoreRooms('demo', token, () => json({ fields: {} })).hostOf('X')).toBeNull();
    await expect(firestoreRooms('demo', token, () => json({}, 403)).hostOf('X')).rejects.toThrow(
      '403',
    );
  });
});

describe('vertexClient', () => {
  const request = { system: 'sys', brief: 'the brief', schema: { type: 'object' } };

  it('posts the prompt, the brief and the schema to the project and model, as the service', async () => {
    const seen: { url: string; auth: string | null; body: Record<string, unknown> }[] = [];
    const fetchFn: typeof fetch = (input, init) => {
      seen.push({
        url: urlOf(input),
        auth: new Headers(init?.headers).get('Authorization'),
        body: JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<
          string,
          unknown
        >,
      });
      return json({
        candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }],
        usageMetadata: { promptTokenCount: 800, candidatesTokenCount: 120, thoughtsTokenCount: 5 },
      });
    };
    const client = vertexClient({
      projectId: 'demo',
      location: 'us-central1',
      model: 'm1',
      accessToken: () => Promise.resolve('tok'),
      fetch: fetchFn,
    });
    const reply = await client.generate(request, new AbortController().signal);
    expect(reply).toEqual({ text: '{"a":1}', inputTokens: 800, outputTokens: 125 });
    const call = seen[0];
    if (call === undefined) throw new Error('no call was made');
    expect(call.url).toBe(
      'https://us-central1-aiplatform.googleapis.com/v1/projects/demo/locations/us-central1/publishers/google/models/m1:generateContent',
    );
    expect(call.auth).toBe('Bearer tok');
    expect(JSON.stringify(call.body)).toContain('the brief');
    expect(call.body['generationConfig']).toMatchObject({
      responseMimeType: 'application/json',
      responseJsonSchema: { type: 'object' },
    });
  });

  it('throws on a refused call, and answers empty text when the model returned none', async () => {
    const make = (fetchFn: typeof fetch) =>
      vertexClient({
        projectId: 'd',
        location: 'us-central1',
        model: 'm',
        accessToken: () => Promise.resolve('t'),
        fetch: fetchFn,
      });
    await expect(
      make(() => json({}, 429)).generate(request, new AbortController().signal),
    ).rejects.toThrow('429');
    expect(await make(() => json({})).generate(request, new AbortController().signal)).toEqual({
      text: '',
      inputTokens: null,
      outputTokens: null,
    });
  });

  it('calls the global endpoint, which has no regional host prefix', async () => {
    let url = '';
    const client = vertexClient({
      projectId: 'demo',
      location: 'global',
      model: 'm1',
      accessToken: () => Promise.resolve('tok'),
      fetch: (input) => {
        url = urlOf(input);
        return json({});
      },
    });
    await client.generate(request, new AbortController().signal);
    expect(url).toBe(
      'https://aiplatform.googleapis.com/v1/projects/demo/locations/global/publishers/google/models/m1:generateContent',
    );
  });

  it("carries the upstream's status and error message on a refused call, and nothing from the request", async () => {
    const client = vertexClient({
      projectId: 'demo',
      location: 'global',
      model: 'm1',
      accessToken: () => Promise.resolve('tok'),
      fetch: () =>
        json({ error: { code: 404, message: 'Publisher model `m1` was not found.' } }, 404),
    });
    const error = await client.generate(request, new AbortController().signal).then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ status: 404, detail: 'Publisher model `m1` was not found.' });
  });

  it('keeps no detail when the refusal is not JSON, and cuts a long message short', async () => {
    const make = (fetchFn: typeof fetch) =>
      vertexClient({
        projectId: 'd',
        location: 'global',
        model: 'm',
        accessToken: () => Promise.resolve('t'),
        fetch: fetchFn,
      });
    const html = await make(() =>
      Promise.resolve(new Response('<html>nope</html>', { status: 404 })),
    )
      .generate(request, new AbortController().signal)
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(html).toMatchObject({ status: 404, detail: null });
    const long = await make(() => json({ error: { message: 'x'.repeat(1000) } }, 400))
      .generate(request, new AbortController().signal)
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect((long as UpstreamError).detail).toHaveLength(300);
  });
});
