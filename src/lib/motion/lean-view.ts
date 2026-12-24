import { degreesText } from "@/lib/numbers";
import { everyFrame, prefersCalm, Spring } from "./spring";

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

  to(degrees: number, isInstant = false) {
    this.stop();
    this.spring.goal = degrees;
    const find = <T extends Element>(name: string) => [...this.root.querySelectorAll<T & (HTMLElement | SVGElement)>(`[${name}]`)];
    const [turning, arcs, numbers] = [find("data-leans"), find("data-lean-arc"), find("data-lean-number")];
    const show = (angle: number) => {
      for (const el of turning) {
        el.style.rotate = `${angle.toFixed(3)}deg`;
        el.style.scale = stepBack(el.getAttribute("data-leans") ?? "", angle).toFixed(4);
      }
      for (const el of arcs) el.style.strokeDasharray = `${Math.max(0, angle).toFixed(2)} 100`;
      for (const el of numbers) el.textContent = `${degreesText(angle)}°`;
    };
    if (isInstant || prefersCalm() || this.spring.isStill()) {
      this.spring.rest();
      return show(degrees);
    }
    show(this.spring.value);
    this.stop = everyFrame((seconds) => {
      this.spring.advance(seconds);
      const isDone = this.spring.isStill(0.004);
      if (isDone) this.spring.rest();
      show(this.spring.value);
      return !isDone;
    });
  }

  destroy() {
    this.stop();
  }
}

function stepBack(sizes: string, angle: number): number {
  const [half, tall, free] = sizes.split(" ").map(Number);
  if (!free) return 1;
  const turn = (Math.abs(angle) * Math.PI) / 180;
  return Math.min(1, free / (half * Math.cos(turn) + tall * Math.sin(turn)));
}
