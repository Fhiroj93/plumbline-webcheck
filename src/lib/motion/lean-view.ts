import { degreesText } from "@/lib/numbers";
import { everyFrame, prefersCalm, Spring } from "./spring";

/** How many places of the movement are handed to the browser for each second. */
const STEPS = 30;
/** The wall stands still when less than this many degrees are missing. */
const PRECISION = 0.012;

/**
 * Tilts the drawing and counts the number that belongs to it. Both read the same spring, so the
 * number always says what the drawing shows at that moment.
 *
 *   data-leans          turns around its base. Its value can be "half its width, its height, free space to the
 *                       right" in pixels: then it steps back a little instead of leaning out of the picture.
 *   data-lean-arc       an arc of 12 units that is shown up to the angle
 *   data-lean-number    gets the angle as text
 */
export class LeanView {
  /** Heavy and slow, like a wall that gives way: it goes too far, comes back and settles. */
  private readonly spring = new Spring(0, 26, 3.4);
  private stop: () => void = () => undefined;

  constructor(private readonly root: HTMLElement) {}

  to(degrees: number) {
    this.stop();
    this.spring.goal = degrees;
    const find = <T extends Element>(name: string) => [...this.root.querySelectorAll<T & (HTMLElement | SVGElement)>(`[${name}]`)];
    const [turning, arcs, numbers] = [find("data-leans"), find("data-lean-arc"), find("data-lean-number")];
    let [shownArc, shownText] = ["", ""];
    // The arc and the number are painted again when they change, so they only change when it can be seen.
    const show = (angle: number) => {
      const [arc, text] = [`${Math.max(0, angle).toFixed(1)} 100`, `${degreesText(angle)}°`];
      if (arc !== shownArc) for (const el of arcs) el.style.strokeDasharray = arc;
      if (text !== shownText) for (const el of numbers) el.textContent = text;
      [shownArc, shownText] = [arc, text];
    };
    for (const el of turning) el.style.transform = turned(el, degrees);
    if (prefersCalm() || this.spring.isStill()) {
      this.spring.rest();
      return show(degrees);
    }

    // The browser gets the whole movement of the drawing at once. Then it can turn it without waiting for this page.
    const way = this.spring.rehearse(1 / STEPS, PRECISION);
    const moves = turning.map((el) => el.animate(way.map((angle) => ({ transform: turned(el, angle) })), ((way.length - 1) / STEPS) * 1000));
    show(this.spring.value);
    const stopCounting = everyFrame((seconds) => {
      this.spring.advance(seconds);
      const isDone = this.spring.isStill(PRECISION);
      if (isDone) this.spring.rest();
      show(this.spring.value);
      return !isDone;
    });
    this.stop = () => {
      stopCounting();
      for (const move of moves) move.cancel();
    };
  }

  destroy() {
    this.stop();
  }
}

const turned = (el: Element, angle: number) => `rotate(${angle.toFixed(3)}deg) scale(${stepBack(el.getAttribute("data-leans") ?? "", angle).toFixed(4)})`;

function stepBack(sizes: string, angle: number): number {
  const [half, tall, free] = sizes.split(" ").map(Number);
  if (!free) return 1;
  const turn = (Math.abs(angle) * Math.PI) / 180;
  return Math.min(1, free / (half * Math.cos(turn) + tall * Math.sin(turn)));
}
