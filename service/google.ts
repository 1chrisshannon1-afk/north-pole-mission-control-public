/** An OAuth access token for the service's own identity. */
export type AccessToken = () => Promise<string>;

const METADATA_TOKEN =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

/**
 * The access token of the identity Cloud Run runs the service as, from its metadata server. Keyless:
 * there is no key file to read. It is kept until a minute before it expires.
 */
export function metadataAccessToken(
  fetchFn: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init),
  now: () => number = () => Date.now(),
): AccessToken {
  let cached: { token: string; until: number } | null = null;
  return async () => {
    if (cached !== null && now() < cached.until) return cached.token;
    const response = await fetchFn(METADATA_TOKEN, { headers: { 'Metadata-Flavor': 'Google' } });
    if (!response.ok) throw new Error(`The metadata server answered ${String(response.status)}.`);
    const body = (await response.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== 'string' || typeof body.expires_in !== 'number') {
      throw new Error('The metadata server returned a token answer that was not understood.');
    }
    cached = { token: body.access_token, until: now() + (body.expires_in - 60) * 1000 };
    return body.access_token;
  };
}
