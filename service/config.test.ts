import { describe, expect, it } from 'vitest';
import { configFromEnv } from './config';

describe('configFromEnv', () => {
  it('reads the Firebase web configuration from the environment', () => {
    expect(
      configFromEnv({
        FIREBASE_API_KEY: 'k',
        FIREBASE_AUTH_DOMAIN: 'd.example',
        FIREBASE_PROJECT_ID: 'p',
      }),
    ).toEqual({
      firebase: { apiKey: 'k', authDomain: 'd.example', projectId: 'p' },
      sourceUrl: null,
    });
  });

  it('reports no cloud project when none of the names is set', () => {
    expect(configFromEnv({})).toEqual({ firebase: null, sourceUrl: null });
    expect(configFromEnv({ FIREBASE_API_KEY: '' })).toEqual({ firebase: null, sourceUrl: null });
  });

  it('refuses a partial configuration instead of quietly serving none', () => {
    expect(() => configFromEnv({ FIREBASE_API_KEY: 'k' })).toThrow(
      /FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID/,
    );
  });

  it('reads the link to the source, and serves none when it is unset or empty', () => {
    expect(configFromEnv({ SOURCE_URL: 'https://code.example/repo' }).sourceUrl).toBe(
      'https://code.example/repo',
    );
    expect(configFromEnv({ SOURCE_URL: '' }).sourceUrl).toBeNull();
    expect(configFromEnv({}).sourceUrl).toBeNull();
  });

  it('refuses a link that is not an https address instead of drawing it into a QR code', () => {
    for (const bad of ['javascript:alert(1)', 'http://code.example', 'not a url']) {
      expect(() => configFromEnv({ SOURCE_URL: bad })).toThrow(/SOURCE_URL/);
    }
  });
});
