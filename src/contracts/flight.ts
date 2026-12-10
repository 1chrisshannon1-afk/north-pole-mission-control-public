import { z } from 'zod';
import { CityId } from './ids';

/**
 * The sleigh's flight, as the stage and the phones both keep to it: the cities in the order midnight
 * reaches them, when the flight began on the host's clock, and how long each leg takes. The sleigh
 * reaches city `i` (from 0) at `startedAt + (i + 1) * msPerCity`; that moment is the city's ping.
 */
export const Flight = z.strictObject({
  route: z.array(CityId),
  /** Real milliseconds on the host's clock. */
  startedAt: z.number().min(0),
  msPerCity: z.number().positive(),
});
export type Flight = z.infer<typeof Flight>;
