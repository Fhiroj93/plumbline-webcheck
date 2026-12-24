import type { Drawing } from "@/lib/drawing/layout";
import { prefersCalm } from "./spring";

/**
 * The pen that draws a page part after part. Two thin guide lines travel to the corner of the part
 * that is next, like the rulers of a drawing board. Parts can arrive while the pen is moving: the
 * server is often faster than the hand.
 *
 * It only switches parts on with a data attribute. How a line grows is written in drawing.css.
 */
const QUICKEST = 34;
const SLOWEST = 120;
/** A long page should not take longer to draw than this, in milliseconds. */
const PATIENCE = 2600;
const LAST_STROKE = 420;

export class Drafter {
  private readonly drawn = new Set<string>();
  private queue: string[] = [];
  private boxes = new Map<string, { x: number; y: number }>();
  private timer = 0;
  private isLast = false;
  private wandering = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly onDone: () => void,
  ) {}

  /** Until the page arrives, the guides look around on the empty sheet. */
  wait() {
    if (prefersCalm()) return;
    const places = [[0.22, 0.2], [0.7, 0.34], [0.4, 0.62], [0.82, 0.76], [0.14, 0.48], [0.56, 0.14]];
    let at = 0;
    const step = () => {
      const [x, y] = places[at++ % places.length];
      this.guide(x * 100, y * 100, "%");
      this.wandering = window.setTimeout(step, 620);
    };
    step();
  }

  /** Adds the parts of a drawing that are not on the sheet yet. "isLast" means that no more will follow. */
  draw(drawing: Drawing, isLast: boolean) {
    clearTimeout(this.wandering);
    this.isLast = isLast;
    this.boxes = new Map(drawing.parts.map((part) => [String(part.id), { x: ((part.box.x - drawing.view.x) / drawing.view.w) * 100, y: ((part.box.y - drawing.view.y) / drawing.view.h) * 100 }]));
    const known = new Set([...this.drawn, ...this.queue]);
    this.queue.push(...drawing.parts.map((part) => String(part.id)).filter((id) => !known.has(id)));
    if (prefersCalm()) {
      this.queue.splice(0).forEach((id) => this.show(id));
      if (isLast) this.onDone();
      return;
    }
    if (!this.timer) this.next(performance.now());
  }

  destroy() {
    clearTimeout(this.timer);
    clearTimeout(this.wandering);
  }

  private next(planned: number) {
    this.timer = 0;
    const id = this.queue.shift();
    if (id === undefined) {
      this.root.toggleAttribute("data-resting", true);
      if (this.isLast) this.timer = window.setTimeout(this.onDone, LAST_STROKE);
      return;
    }
    this.root.toggleAttribute("data-resting", false);
    this.show(id);
    const pause = Math.min(SLOWEST, Math.max(QUICKEST, PATIENCE / (this.queue.length + this.drawn.size)));
    // Counting from the planned time lets the pen catch up after a slow frame or a hidden tab.
    const due = planned + pause;
    this.timer = window.setTimeout(() => this.next(Math.max(due, performance.now() - 500)), Math.max(0, due - performance.now()));
  }

  private show(id: string) {
    this.drawn.add(id);
    const box = this.boxes.get(id);
    if (box) this.guide(box.x, box.y, "%");
    for (const el of this.root.querySelectorAll<SVGGElement>(`[data-part="${id}"]`)) el.dataset.on = "";
  }

  private guide(x: number, y: number, unit: "%") {
    this.root.style.setProperty("--guide-x", `${x.toFixed(1)}${unit}`);
    this.root.style.setProperty("--guide-y", `${y.toFixed(1)}${unit}`);
  }
}
