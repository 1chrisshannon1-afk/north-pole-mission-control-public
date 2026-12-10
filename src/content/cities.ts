import type { City } from '../contracts';

/**
 * The places the audience wishes to: a short list in Colorado, so the phone's picker fits one screen.
 * Where a wish goes changes only the delivery order and the route drawing, never Readiness, so these
 * sit in the americas region and the world's demand is split as before.
 */
const colorado: City[] = [
  { id: 'pueblo', name: 'Pueblo', latitude: 38.25, longitude: -104.61 },
  { id: 'coloradoSprings', name: 'Colorado Springs', latitude: 38.83, longitude: -104.82 },
  { id: 'denver', name: 'Denver', latitude: 39.74, longitude: -104.99 },
  { id: 'fortCollins', name: 'Fort Collins', latitude: 40.59, longitude: -105.08 },
  { id: 'boulder', name: 'Boulder', latitude: 40.01, longitude: -105.27 },
  { id: 'aspen', name: 'Aspen', latitude: 39.19, longitude: -106.82 },
].map((place) => ({ ...place, region: 'americas', audience: true }));

/** The world's cities are the world's demand and give the globe route its span. */
const world: City[] = [
  { id: 'auckland', name: 'Auckland', region: 'oceania', latitude: -36.85, longitude: 174.76 },
  { id: 'sydney', name: 'Sydney', region: 'oceania', latitude: -33.87, longitude: 151.21 },
  { id: 'tokyo', name: 'Tokyo', region: 'asia', latitude: 35.68, longitude: 139.69 },
  { id: 'seoul', name: 'Seoul', region: 'asia', latitude: 37.57, longitude: 126.98 },
  { id: 'singapore', name: 'Singapore', region: 'asia', latitude: 1.35, longitude: 103.82 },
  { id: 'beijing', name: 'Beijing', region: 'asia', latitude: 39.9, longitude: 116.41 },
  { id: 'mumbai', name: 'Mumbai', region: 'asia', latitude: 19.08, longitude: 72.88 },
  { id: 'dubai', name: 'Dubai', region: 'asia', latitude: 25.2, longitude: 55.27 },
  { id: 'moscow', name: 'Moscow', region: 'europe', latitude: 55.76, longitude: 37.62 },
  { id: 'istanbul', name: 'Istanbul', region: 'europe', latitude: 41.01, longitude: 28.98 },
  { id: 'cairo', name: 'Cairo', region: 'africa', latitude: 30.04, longitude: 31.24 },
  { id: 'nairobi', name: 'Nairobi', region: 'africa', latitude: -1.29, longitude: 36.82 },
  { id: 'capeTown', name: 'Cape Town', region: 'africa', latitude: -33.92, longitude: 18.42 },
  { id: 'berlin', name: 'Berlin', region: 'europe', latitude: 52.52, longitude: 13.4 },
  { id: 'paris', name: 'Paris', region: 'europe', latitude: 48.86, longitude: 2.35 },
  { id: 'london', name: 'London', region: 'europe', latitude: 51.51, longitude: -0.13 },
  { id: 'lagos', name: 'Lagos', region: 'africa', latitude: 6.52, longitude: 3.38 },
  { id: 'saoPaulo', name: 'São Paulo', region: 'americas', latitude: -23.55, longitude: -46.63 },
  { id: 'newYork', name: 'New York', region: 'americas', latitude: 40.71, longitude: -74.01 },
  { id: 'mexicoCity', name: 'Mexico City', region: 'americas', latitude: 19.43, longitude: -99.13 },
  { id: 'chicago', name: 'Chicago', region: 'americas', latitude: 41.88, longitude: -87.63 },
  {
    id: 'losAngeles',
    name: 'Los Angeles',
    region: 'americas',
    latitude: 34.05,
    longitude: -118.24,
  },
  { id: 'honolulu', name: 'Honolulu', region: 'oceania', latitude: 21.31, longitude: -157.86 },
];

/** Every stop on the sleigh's route: the world's cities and the Colorado places. */
export const cities: City[] = [...world, ...colorado];
