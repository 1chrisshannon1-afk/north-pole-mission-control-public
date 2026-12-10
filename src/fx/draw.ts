import type { FxView } from './model';

/** Colours the page chose, as CSS colour strings. The module holds none of its own. */
export interface Palette {
  snow: string;
  flash: string;
  /** The name tag's background and its lettering. */
  tag: string;
  tagText: string;
  confetti: readonly string[];
}

/** The part of a 2D canvas the drawing uses, so a test can hand in a counting stand-in. */
export type Canvas2D = Pick<
  CanvasRenderingContext2D,
  'clearRect' | 'fillRect' | 'beginPath' | 'arc' | 'fill' | 'fillText' | 'save' | 'restore'
> & {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  globalAlpha: number;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

/** The toy's size and the name tag's, as shares of the screen's height. */
const TOY_SHARE = 0.05;
const NAME_SHARE = 0.026;
/**
 * How far above the lane a walker reaches, as a share of the screen's height: its name tag, the toy over it
 * and the hop of a step. The page keeps a floor lane at least this tall (`size.stageFloor`), so a walker
 * is drawn inside it and never over the round card, the ring or the headline above.
 */
export const WALKER_REACH = 0.1;
/** The longest name a tag shows: a longer one gives its first word, or is cut with an ellipsis. */
const NAME_CHARS = 10;

const tagName = (name: string): string => {
  const letters = Array.from(name);
  if (letters.length <= NAME_CHARS) return name;
  const first = Array.from(name.split(' ')[0] ?? '');
  if (first.length > 0 && first.length <= NAME_CHARS) return first.join('');
  return `${letters.slice(0, NAME_CHARS - 1).join('')}…`;
};

/** Draw one frame of `view` onto `ctx`, `width` by `height` pixels. Cost grows only with the limits. */
export function draw(
  ctx: Canvas2D,
  view: FxView,
  palette: Palette,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);

  if (view.flakes.length > 0) {
    ctx.fillStyle = palette.snow;
    for (const f of view.flakes) {
      const r = f.r * height;
      // Its own path: an arc with no moveTo is joined by a line to whatever the path held before.
      ctx.beginPath();
      ctx.arc(f.x * width + r, f.y * height, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const colours = palette.confetti;
  if (colours.length > 0) {
    for (const p of view.pieces) {
      ctx.fillStyle = colours[p.colour % colours.length] ?? palette.snow;
      const w = Math.max(1, Math.abs(Math.cos(p.turn)) * height * 0.012);
      ctx.fillRect(p.x * width, p.y * height, w, height * 0.008);
    }
  }

  if (view.walkers.length > 0) {
    const nameSize = Math.round(height * NAME_SHARE);
    const tagHeight = nameSize * 1.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const w of view.walkers) {
      const bottom = w.y * height;
      const label = tagName(w.name);
      const tagWidth = Math.max(
        nameSize * 2.2,
        Array.from(label).length * nameSize * 0.62 + nameSize,
      );
      // Never clipped: the tag stays whole inside the screen, whatever the spot asks for.
      const half = tagWidth / 2 + 2;
      const x = Math.min(width - half, Math.max(half, w.x * width));
      ctx.globalAlpha = w.fade;
      ctx.font = `${String(Math.round(height * TOY_SHARE))}px system-ui, sans-serif`;
      ctx.fillText(w.emoji, x, bottom - tagHeight - height * TOY_SHARE * 0.55);
      ctx.fillStyle = palette.tag;
      ctx.fillRect(x - tagWidth / 2, bottom - tagHeight, tagWidth, tagHeight);
      ctx.fillStyle = palette.tagText;
      ctx.font = `bold ${String(nameSize)}px system-ui, sans-serif`;
      ctx.fillText(label, x, bottom - tagHeight / 2);
    }
    ctx.globalAlpha = 1;
  }

  if (view.flash > 0) {
    ctx.globalAlpha = view.flash;
    ctx.fillStyle = palette.flash;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
}
