import { useEffect, useRef, useState } from 'react';
import type { City, Flight } from '../../contracts';
import { v } from '../../ui-kit';
import { caption, deliveredCount, tripLeg } from './christmasEveModel';
import { christmasEveCss } from './christmasEveCss';
import { drawFrame, type Palette } from './globe';

/** The theme's colours as the canvas can use them: read from the page once, since a canvas cannot read `var()`. */
function readPalette(probe: HTMLElement): { palette: Palette; fontFamily: string } {
  const read = (token: string): string => {
    probe.style.color = token;
    return getComputedStyle(probe).color;
  };
  const { colour, font } = v;
  probe.style.fontFamily = font.display;
  const fontFamily = getComputedStyle(probe).fontFamily;
  return {
    fontFamily,
    palette: {
      sea: read(colour.panel),
      land: read(colour.raised),
      outline: read(colour.border),
      trail: read(colour.good),
      dot: read(colour.muted),
      reached: read(colour.good),
      ping: read(colour.accent),
      label: read(colour.text),
      halo: read(colour.bg),
    },
  };
}

/**
 * The Christmas Eve takeover: a full-screen globe (or the flat map) with the sleigh
 * flying from the North Pole through the flight's route and home again, a ping at each city, the
 * delivered counter, and the audience's cities labelled with elf names. It draws from the flight and the host's clock and nothing else, so the
 * pings it shows are the moments the phones are told. If the page cannot draw on a canvas it says so.
 */
export function ChristmasEve({
  flight,
  cities,
  now,
  delivered,
  labels,
  wishLines,
  flat,
}: {
  flight: Flight;
  /** The route's cities, in the order the flight visits them. */
  cities: readonly City[];
  /** The host's clock, the one the flight began on. */
  now: () => number;
  /** Wishes the sleigh carries in all; the counter climbs to it. */
  delivered: number;
  /** Elf names by city id. */
  labels: ReadonlyMap<string, string>;
  /** One room wish by city id, as the caption names it ("Captain Tinsel's drone"). */
  wishLines: ReadonlyMap<string, string>;
  flat: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);
  const [canDraw, setCanDraw] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (canvas === null || ctx === null) {
      setCanDraw(false);
      return;
    }
    const { palette, fontFamily } = readPalette(canvas);
    let frame = 0;
    let seen = 0;
    const tick = (): void => {
      const dpr = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const at = now();
      const leg = tripLeg(flight, at);
      drawFrame(ctx, {
        width,
        height,
        flat,
        route: cities,
        flight,
        leg,
        now: at,
        labels,
        palette,
        fontFamily,
      });
      if (countRef.current !== null) {
        countRef.current.textContent = String(deliveredCount(delivered, leg, cities.length));
      }
      // The caption changes at each city and when the sleigh lands.
      if (Math.floor(leg) !== seen) {
        seen = Math.floor(leg);
        setStep(seen);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [flight, cities, now, delivered, labels, flat]);

  return (
    <div className="np-eve" data-map={flat ? 'flat' : 'globe'}>
      <style>{christmasEveCss()}</style>
      <canvas
        ref={canvasRef}
        className="np-eve__map"
        role="img"
        aria-label={`${flat ? 'Flat map' : 'Globe'} of the sleigh's flight around the world`}
      />
      <h1 className="np-eve__title">
        <span aria-hidden="true">🎄</span> CHRISTMAS EVE
      </h1>
      <p className="np-eve__count">
        <span ref={countRef}>0</span>
        <small>gifts delivered</small>
      </p>
      <p className="np-eve__where" role="status">
        {caption({ cities, step, wishLines })}
      </p>
      {canDraw ? null : (
        <p className="np-eve__problem" role="alert">
          This screen cannot draw the map, so the flight is not shown. The phones are still told.
        </p>
      )}
    </div>
  );
}
