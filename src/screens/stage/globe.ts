import {
  geoDistance,
  geoEquirectangular,
  geoGraticule10,
  geoOrthographic,
  geoPath,
  type GeoProjection,
} from 'd3-geo';
import type { City, Flight } from '../../contracts';
import { pingTime } from '../../showrunner';
import { land } from './land';
import {
  homeTrail,
  POLE_LATITUDE,
  sleighPath,
  sleighPosition,
  type LonLat,
} from './christmasEveModel';

/** Colours as the canvas needs them: resolved from the theme's tokens, since a canvas cannot read `var()`. */
export interface Palette {
  sea: string;
  land: string;
  outline: string;
  trail: string;
  dot: string;
  reached: string;
  ping: string;
  label: string;
  halo: string;
}

export interface Frame {
  width: number;
  height: number;
  flat: boolean;
  /** The cities in route order. */
  route: readonly City[];
  flight: Flight;
  /** Legs flown so far, as `tripLeg` reads it: the cities, then the leg home. */
  leg: number;
  /** The host's clock now, in milliseconds. */
  now: number;
  /** Elf names by city id. */
  labels: ReadonlyMap<string, string>;
  palette: Palette;
  fontFamily: string;
}

/** How long a ping's ring spreads, in milliseconds. */
export const PING_MS = 1400;
/** The globe's least tilt, in degrees, so the northern cities sit toward the viewer; it tips further to follow the sleigh toward the Pole. */
const TILT = 22;
/** The picture's share of the screen's short side taken by the globe's radius. */
const GLOBE_RADIUS = 0.4;

const graticule = geoGraticule10();

function projectionFor(frame: Frame, sleigh: LonLat): GeoProjection {
  const { width, height } = frame;
  if (frame.flat) {
    return geoEquirectangular().fitExtent(
      [
        [width * 0.03, height * 0.16],
        [width * 0.97, height * 0.9],
      ],
      { type: 'Sphere' },
    );
  }
  return geoOrthographic()
    .scale(Math.min(width, height) * GLOBE_RADIUS)
    .translate([width / 2, height * 0.54])
    .rotate([-sleigh[0], -Math.max(TILT, sleigh[1] * 0.75)]);
}

/** Draws one frame of the flight: the map, the sleigh's trail and the cities. */
export function drawFrame(ctx: CanvasRenderingContext2D, frame: Frame): void {
  const { width, height, palette, route, labels, flight, now } = frame;
  const sleigh = sleighPosition(route, frame.leg);
  const projection = projectionFor(frame, sleigh);
  const path = geoPath(projection, ctx);
  const rotation = projection.rotate();
  const facing: LonLat = [-rotation[0], -rotation[1]];
  const visible = (point: LonLat): boolean =>
    frame.flat || geoDistance(facing, point) < Math.PI / 2 - 0.02;
  const unit = Math.min(width, height) / 100;
  const reached = Math.min(route.length, Math.floor(frame.leg));

  ctx.clearRect(0, 0, width, height);

  // The sea, the graticule and the land.
  ctx.beginPath();
  path({ type: 'Sphere' });
  ctx.fillStyle = palette.sea;
  ctx.fill();
  ctx.beginPath();
  path(graticule);
  ctx.strokeStyle = palette.outline;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  path(land);
  ctx.fillStyle = palette.land;
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.stroke();

  // The sleigh's trail: great-circle arcs from the Pole through each city and, once the last is reached, home again.
  const [pole, ...stops] = sleighPath(route);
  const cities = stops.slice(0, -1);
  const flown = Math.min(Math.floor(frame.leg), cities.length);
  const homeward = frame.leg > cities.length;
  const behind: LonLat[] = [
    pole ?? [0, POLE_LATITUDE],
    ...cities.slice(0, flown),
    ...(homeward ? homeTrail(route, frame.leg - cities.length) : [sleigh]),
  ];
  ctx.beginPath();
  path({ type: 'LineString', coordinates: behind });
  ctx.strokeStyle = palette.trail;
  ctx.lineWidth = unit * 0.25;
  ctx.stroke();

  // The cities, their pings and the elf names of the audience.
  ctx.font = `${String(Math.round(unit * 2.2))}px ${frame.fontFamily}`;
  ctx.textBaseline = 'middle';
  route.forEach((city, index) => {
    const at: LonLat = [city.longitude, city.latitude];
    if (!visible(at)) return;
    const xy = projection(at);
    if (xy === null) return;
    const [x, y] = xy;
    const done = index < reached;
    ctx.beginPath();
    ctx.arc(x, y, unit * (done ? 0.6 : 0.4), 0, Math.PI * 2);
    ctx.fillStyle = done ? palette.reached : palette.dot;
    ctx.fill();
    const age = now - (done ? pingTime(flight, index) : Number.POSITIVE_INFINITY);
    if (done && age >= 0 && age < PING_MS) {
      const spread = age / PING_MS;
      ctx.beginPath();
      ctx.arc(x, y, unit * (0.6 + 4 * spread), 0, Math.PI * 2);
      ctx.strokeStyle = palette.ping;
      ctx.globalAlpha = 1 - spread;
      ctx.lineWidth = unit * 0.3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const label = labels.get(city.id);
    if (label !== undefined) {
      ctx.lineWidth = unit * 0.6;
      ctx.strokeStyle = palette.halo;
      ctx.strokeText(label, x + unit, y);
      ctx.fillStyle = palette.label;
      ctx.fillText(label, x + unit, y);
    }
  });

  // The North Pole, where the sleigh starts and ends.
  ctx.font = `${String(Math.round(unit * 2.2))}px ${frame.fontFamily}`;
  const home: LonLat = [pole?.[0] ?? 0, POLE_LATITUDE];
  const homeXy = visible(home) ? projection(home) : null;
  if (homeXy !== null) {
    ctx.beginPath();
    ctx.arc(homeXy[0], homeXy[1], unit * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = palette.ping;
    ctx.fill();
    ctx.lineWidth = unit * 0.6;
    ctx.strokeStyle = palette.halo;
    ctx.strokeText('North Pole', homeXy[0] + unit, homeXy[1]);
    ctx.fillStyle = palette.label;
    ctx.fillText('North Pole', homeXy[0] + unit, homeXy[1]);
  }

  // The sleigh, on top.
  if (visible(sleigh)) {
    const xy = projection(sleigh);
    if (xy !== null) {
      ctx.font = `${String(Math.round(unit * 4.5))}px ${frame.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText('🛷', xy[0], xy[1]);
      ctx.textAlign = 'start';
    }
  }
}
