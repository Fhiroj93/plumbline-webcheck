import { everyFrame, prefersCalm, Spring } from "./spring";

/** How far the cord has to come down before it switches, and how far it can stretch, in pixels. */
const SWITCH_AT = 26;
const LONGEST = 64;

/**
 * A pull cord, like the one of an old lamp. It can be dragged down and springs back when it is let
 * go. A click pulls it by itself. "onPull" is called at the lowest point.
 */
export class Cord {
  private readonly spring = new Spring(0, 260, 11);
  private stopFrames: () => void = () => undefined;
  private from: number | null = null;
  private wasDragged = false;
  private readonly stop = new AbortController();

  constructor(
    private readonly button: HTMLElement,
    private readonly onPull: () => void,
  ) {
    const { signal } = this.stop;
    button.addEventListener("pointerdown", (event) => this.grab(event), { signal });
    button.addEventListener("pointermove", (event) => this.drag(event), { signal });
    button.addEventListener("pointerup", () => this.letGo(true), { signal });
    button.addEventListener("pointercancel", () => this.letGo(false), { signal });
    // The keyboard and screen readers only send a click.
    button.addEventListener("click", () => this.click(), { signal });
  }

  destroy() {
    this.stop.abort();
    this.stopFrames();
  }

  private grab(event: PointerEvent) {
    if (event.button !== 0) return;
    this.button.setPointerCapture(event.pointerId);
    this.stopFrames();
    this.from = event.clientY;
    this.wasDragged = false;
  }

  private drag(event: PointerEvent) {
    if (this.from === null) return;
    const pulled = Math.max(0, event.clientY - this.from);
    if (pulled > 4) this.wasDragged = true;
    // The cord gives way less and less, the further it is pulled.
    this.spring.value = LONGEST * (1 - Math.exp(-pulled / LONGEST));
    this.show();
  }

  private letGo(counts: boolean) {
    if (this.from === null) return;
    this.from = null;
    if (counts && this.wasDragged && this.spring.value > SWITCH_AT) this.onPull();
    if (this.wasDragged) this.springBack();
  }

  private click() {
    if (this.wasDragged) {
      this.wasDragged = false;
      return;
    }
    this.onPull();
    if (prefersCalm()) return;
    this.spring.value = 0;
    this.spring.speed = 620;
    this.springBack();
  }

  private springBack() {
    this.stopFrames();
    this.spring.goal = 0;
    this.stopFrames = everyFrame((seconds) => {
      this.spring.advance(seconds);
      const isDone = this.spring.isStill(0.1);
      if (isDone) this.spring.rest();
      this.show();
      return !isDone;
    });
  }

  private show() {
    this.button.style.setProperty("--pull", `${this.spring.value.toFixed(1)}px`);
  }
}
