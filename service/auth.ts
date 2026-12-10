import { jwtVerify, createRemoteJWKSet, type JWTVerifyGetKey } from 'jose';

/** Who is calling, from the sign-in token the browser sends. */
export interface TokenVerifier {
  /** The caller's uid, or null if the token is missing, forged, expired or for another project. */
  verify(token: string): Promise<string | null>;
}

const FIREBASE_KEYS = new URL(
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
);

/** The public keys that sign Firebase ID tokens; fetched and cached by `jose`. No secret is involved. */
export function firebaseKeys(): JWTVerifyGetKey {
  return createRemoteJWKSet(FIREBASE_KEYS);
}

/** Checks a Firebase ID token's signature, issuer, audience and expiry against the project. */
export function firebaseTokenVerifier(projectId: string, keys: JWTVerifyGetKey): TokenVerifier {
  return {
    async verify(token) {
      try {
        const { payload } = await jwtVerify(token, keys, {
          algorithms: ['RS256'],
          issuer: `https://securetoken.google.com/${projectId}`,
          audience: projectId,
        });
        return typeof payload.sub === 'string' && payload.sub !== '' ? payload.sub : null;
      } catch {
        return null;
      }
    },
  };
}
