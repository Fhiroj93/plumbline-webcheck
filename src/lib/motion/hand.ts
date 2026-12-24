import type { PlumbLine, Point } from "./line";

interface Grab {
  x: number;
  y: number;
  from: Point;
  speed: Point;
}

/** The pointer as a hand: it plucks the string, brushes past the weight, carries it and throws it. */
export class Hand {
  private last: (Point & { time: number }) | null = null;
  private isPlucking = false;
  private grab: Grab | null = null;

  /** "wake" is called whenever the hand has moved the line. A pointer that is somewhere else lets it sleep. */
  constructor(
    private readonly line: PlumbLine,
    private readonly wake: () => void,
  ) {}

  move(event: PointerEvent) {
    if (this.grab) return;
    const now = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const { last, line } = this;
    this.last = now;
    if (!last || now.time - last.time > 120) return;
    const { pivot, bob } = line;
    const stringAt = (y: number) => pivot.x + ((bob.x - pivot.x) * y) / Math.max(1, bob.y);
    const [from, to] = [last.x - stringAt(last.y), now.x - stringAt(now.y)];

    if (this.isPlucking) {
      const isLetGo = Math.abs(to) > 34 || now.y > bob.y - 40;
      line.hold(isLetGo ? null : now.y / bob.y, to);
      if (isLetGo) {
        this.isPlucking = false;
        line.push(Math.sign(to) * 26 * (now.y / bob.y));
      }
    } else if (now.y < bob.y - 40 && Math.sign(from) !== Math.sign(to) && Math.abs(to - from) < 260) {
      this.isPlucking = event.pointerType === "mouse";
      if (!this.isPlucking) line.push(Math.sign(to) * 30);
    } else if (Math.hypot(now.x - bob.x, now.y - bob.y - 60) < 90) {
      const speed = ((now.x - last.x) / Math.max(8, now.time - last.time)) * 1000;
      line.push(Math.max(-90, Math.min(90, speed * 0.06)));
    } else return;
    this.wake();
  }

  take(event: PointerEvent) {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.grab = { x: event.clientX, y: event.clientY, from: { ...this.line.bob }, speed: { x: 0, y: 0 } };
    this.line.carry({ ...this.line.bob });
    this.wake();
  }

  drag(event: PointerEvent) {
    const { grab } = this;
    if (!grab) return;
    const to = { x: grab.from.x + event.clientX - grab.x, y: grab.from.y + event.clientY - grab.y };
    grab.speed = { x: grab.speed.x * 0.6 + event.movementX * 24, y: grab.speed.y * 0.6 + event.movementY * 24 };
    this.line.carry(to);
    this.wake();
  }

  letGo() {
    if (!this.grab) return;
    const limit = (value: number) => Math.max(-1500, Math.min(1500, value));
    this.line.carry(null, { x: limit(this.grab.speed.x), y: limit(this.grab.speed.y) });
    this.grab = null;
    this.wake();
  }
}
