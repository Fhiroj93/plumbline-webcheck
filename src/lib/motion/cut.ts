import type { Point } from "./line";

/** A string that is curved by less than this many pixels counts as straight. It is wider than that itself. */
const CURVE = 1.4;
/** A string that ends less than this many pixels beside its start counts as upright. */
const UPRIGHT = 1.2;
/** The cut may be this many pixels beside the middle of the string. The string covers it. */
const HIDDEN = 0.7;

/**
 * Shows a layer only to the right of the string. The markup is in Beyond.tsx.
 *
 * The layer is a box that hides what is outside of it. Its left edge is laid along the string by moving
 * and slanting the box, and the content is moved and slanted back by the same amount, so it seems to
 * stand still. Nothing is painted again for that. A mask or a path would look the same, but the graphics
 * chip would have to fill the whole window once more in every frame.
 *
 * Only a plucked string needs a real path, because it is curved. That is slow, but it lasts for a moment.
 */
export class Cut {
  private readonly parent: HTMLElement;
  private readonly back: HTMLElement;
  private box = new DOMRect();
  /** The straight cut that is on the page now: where it starts and how far it moves aside for each pixel down. */
  private shown: { start: number; slant: number } | null = null;

  constructor(private readonly layer: HTMLElement) {
    this.parent = layer.parentElement ?? layer;
    this.back = layer.firstElementChild as HTMLElement;
  }

  /** Reads its place. All cuts are read before the first one is moved, or the browser would lay out the page twice. */
  look() {
    this.box = this.parent.getBoundingClientRect();
  }

  along(points: Point[], tall: number) {
    const { box } = this;
    if (box.bottom < -20 || box.top > tall + 20) return;
    const [top, end] = [points[0], points[points.length - 1]];
    const slope = (end.x - top.x) / Math.max(1, end.y - top.y);
    const isStraight = points.every(({ x, y }) => Math.abs(x - top.x - slope * (y - top.y)) < CURVE);
    if (!isStraight) this.curve(points, tall);
    // On whole pixels, because half a pixel would blur the drawing.
    else if (Math.abs(end.x - top.x) < UPRIGHT) this.slant(Math.round(((top.x + end.x) / 2 - box.left) * devicePixelRatio) / devicePixelRatio, 0);
    else this.slant(top.x - box.left + slope * (box.top - top.y), slope);
  }

  private slant(start: number, slant: number) {
    const { shown, layer, back } = this;
    const moved = shown ? start - shown.start : Infinity;
    const isUpright = slant === 0;
    if (shown && isUpright === (shown.slant === 0) && Math.abs(moved) < HIDDEN && Math.abs(moved + (slant - shown.slant) * this.box.height) < HIDDEN) return;
    layer.style.transform = `matrix(1,0,${slant.toFixed(5)},1,${start.toFixed(2)},0)`;
    back.style.transform = `matrix(1,0,${(-slant).toFixed(5)},1,${(-start).toFixed(2)},0)`;
    layer.style.clipPath = back.style.clipPath = "none";
    this.shown = { start, slant };
  }

  /** Below the weight the cut goes on in the same direction. */
  private curve(points: Point[], tall: number) {
    const { box, layer, back } = this;
    const [above, end] = [points[points.length - 4], points[points.length - 1]];
    const slope = (end.x - above.x) / Math.max(1, end.y - above.y);
    const below = { x: end.x + slope * (tall * 1.2 - end.y), y: tall * 1.2 };
    const outline = [{ x: points[0].x, y: -tall }, ...points, below].map(({ x, y }) => `${(x - box.left).toFixed(1)}px ${(y - box.top).toFixed(1)}px`);
    const right = box.width + 400;
    layer.style.clipPath = `polygon(${outline.join(",")},${right}px ${(below.y - box.top).toFixed(1)}px,${right}px ${-tall - box.top}px)`;
    layer.style.transform = back.style.transform = back.style.clipPath = "none";
    this.shown = null;
  }
}
