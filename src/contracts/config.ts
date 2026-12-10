import { z } from 'zod';

/**
 * The Firebase web configuration a browser needs to sign in and reach the room. All three are public
 * identifiers (the key is restricted to the site's address), but they differ per deployment, so they
 * reach the browser at run time from `GET /api/config` and are never part of the built site.
 */
export const FirebaseWebConfig = z.strictObject({
  apiKey: z.string().min(1),
  authDomain: z.string().min(1),
  projectId: z.string().min(1),
});
export type FirebaseWebConfig = z.infer<typeof FirebaseWebConfig>;

/**
 * Where the finale sends people to read the source: an https address, set by the deployment. A
 * `javascript:` or `http:` address is not one, so it is refused rather than drawn into a QR code.
 */
export const SourceUrl = z
  .url()
  .refine((url) => url.startsWith('https://'), 'must be an https address');

/**
 * The body of `GET /api/config`. `firebase` is null when the deployment has no cloud project. The
 * stage and phone routes read it to choose the room adapter (`src/roomChoice.ts`); with no project
 * they run the Local room and show an offline banner (ground rule 7). The finale reads `sourceUrl`.
 */
export const PublicConfig = z.strictObject({
  firebase: FirebaseWebConfig.nullable(),
  /** The link to this repository, or null when the deployment names none: the finale then shows no link. */
  sourceUrl: SourceUrl.nullable().default(null),
});
export type PublicConfig = z.infer<typeof PublicConfig>;
