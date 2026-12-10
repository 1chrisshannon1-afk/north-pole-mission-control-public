import type { FeatureCollection, MultiPolygon } from 'geojson';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import atlas from 'world-atlas/land-110m.json';

/**
 * The land of the world, Natural Earth's 1:110m land shapes, bundled with the site from the
 * `world-atlas` package (CREDITS.md). Nothing is fetched at run time, so the globe draws with no network.
 */
export const land: FeatureCollection<MultiPolygon> = feature(
  atlas as unknown as Topology,
  (atlas as unknown as Topology).objects['land'] as Parameters<typeof feature>[1],
) as unknown as FeatureCollection<MultiPolygon>;
