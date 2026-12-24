import { Dust } from "./dust";
import { PlumbLine, type Point } from "./line";
import { cutAlong, strokeAlong } from "./paint";
import { hangAt, readSheet, type Sheet } from "./sheet";

/**
 * Puts the plumb line on the page: draws the string, moves the weight, cuts the fields along the
 * string, and turns scrolling, touching and dragging into forces. It sleeps as soon as nothing moves.
 */
interface Parts {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  /** The weight. Its point of rotation is where the string is tied to it. */
  bob: HTMLElement;
}

export class PlumbView {
  private readonly line = new PlumbLine();
  private readonly dust = new Dust();
  private readonly canvas: CanvasRenderingContext2D;
  private readonly stop = new AbortController();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Kept, because asking the page for it in every frame costs time. */
  private bobHeight = 0;
  private readonly sizes: ResizeObserver;
  /** The string has another colour in the other theme. */
  private readonly theme = new MutationObserver(() => this.measure(false));
  private sheet: Sheet = { bands: [], hangs: [], splits: [], ground: null };
  private frame = 0;
  private before = 0;
  private drawn: [number, number] | null = null;
  private scroll = 0;
  private pointer: (Point & { time: number }) | null = null;
  private plucked = false;
  private grab: { x: number; y: number; from: Point; speed: Point } | null = null;
  private isGrounded = false;
  /** True while the string gets longer or shorter. */
  private isGrowing = false;
  /** Runs while the string is being pulled aside for a snap. */
  private pull: { began: number; done: () => void } | null = null;

  constructor(private readonly parts: Parts) {
    this.canvas = parts.canvas.getContext("2d") as CanvasRenderingContext2D;
    const { signal } = this.stop;
    const passive = { passive: true, signal };
    addEventListener("scroll", () => this.onScroll(), passive);
    addEventListener("pointermove", (event) => this.onPointer(event), passive);
    addEventListener("resize", () => this.measure(true), passive);
    document.addEventListener("visibilitychange", () => (document.hidden ? this.sleep() : this.wake()), { signal });
    parts.bob.addEventListener("pointerdown", (event) => this.onGrab(event), { signal });
    parts.bob.addEventListener("pointermove", (event) => this.onDrag(event), { signal });
    for (const end of ["pointerup", "pointercancel"] as const) parts.bob.addEventListener(end, () => this.onLetGo(), { signal });
    this.sizes = new ResizeObserver(() => this.measure(false));
    this.sizes.observe(document.body);
    this.theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.scroll = window.scrollY;
    this.measure(true);
    if (!this.calm.matches && this.scroll < innerHeight / 2) this.line.drop();
    document.documentElement.dataset.line = "live";
    this.wake();
  }

  destroy() {
    this.stop.abort();
    this.sizes.disconnect();
    this.theme.disconnect();
    this.sleep();
    delete document.documentElement.dataset.line;
  }

  /** Call after parts of the page were added or removed. */
  refresh() {
    this.measure(false);
  }

  get x() {
    return this.line.pivot.x;
  }

  nudge(force: number) {
    if (this.calm.matches) return;
    this.line.push(force);
    this.wake();
  }

  /** Pulls the string aside and lets it go, like a chalk line. Resolves at the moment it is let go. */
  snap(): Promise<void> {
    if (this.calm.matches) return Promise.resolve();
    this.wake();
    return new Promise((done) => {
      this.pull = { began: performance.now(), done };
    });
  }

  private get reach() {
    return innerHeight - this.bobHeight - (innerWidth < 700 ? 14 : 26);
  }

  private measure(isNew: boolean) {
    const { canvas } = this.parts;
    const scale = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(innerWidth * scale) || canvas.height !== Math.round(innerHeight * scale)) {
      canvas.width = Math.round(innerWidth * scale);
      canvas.height = Math.round(innerHeight * scale);
      this.canvas.setTransform(scale, 0, 0, scale, 0, 0);
      this.drawn = null;
    }
    this.sheet = readSheet();
    this.bobHeight = this.parts.bob.offsetHeight;
    const hang = hangAt(this.sheet.hangs, this.scroll + innerHeight * 0.5);
    if (isNew && hang) this.line.hang(hang.x, this.reach * hang.reach);
    this.wake();
  }

  private onScroll() {
    const moved = window.scrollY - this.scroll;
    this.scroll = window.scrollY;
    // The page drags a little air along. Pushing with the swing, never against it, feels natural.
    const side = Math.sign(this.line.velocity.x) || (moved > 0 ? 1 : -1);
    if (!this.calm.matches) this.line.push(side * Math.min(70, Math.abs(moved) * 1.1), 0);
    this.wake();
  }

  private onPointer(event: PointerEvent) {
    if (this.calm.matches || this.grab || this.pull) return;
    const now = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const last = this.pointer;
    this.pointer = now;
    if (!last || now.time - last.time > 120) return;
    const { pivot, bob } = this.line;
    const stringAt = (y: number) => pivot.x + ((bob.x - pivot.x) * y) / Math.max(1, bob.y);
    const [from, to] = [last.x - stringAt(last.y), now.x - stringAt(now.y)];

    if (this.plucked) {
      const isLetGo = Math.abs(to) > 34 || now.y > bob.y - 40;
      this.line.hold(isLetGo ? null : now.y / bob.y, to);
      if (isLetGo) {
        this.plucked = false;
        this.line.push(Math.sign(to) * 26 * (now.y / bob.y));
      }
    } else if (now.y < bob.y - 40 && Math.sign(from) !== Math.sign(to) && Math.abs(to - from) < 260) {
      this.plucked = event.pointerType === "mouse";
      if (!this.plucked) this.line.push(Math.sign(to) * 30);
    } else if (Math.hypot(now.x - bob.x, now.y - bob.y - 60) < 90) {
      const speed = ((now.x - last.x) / Math.max(8, now.time - last.time)) * 1000;
      this.line.push(Math.max(-90, Math.min(90, speed * 0.06)));
    }
    this.wake();
  }

  private onGrab(event: PointerEvent) {
    if (this.calm.matches || event.button !== 0) return;
    this.parts.bob.setPointerCapture(event.pointerId);
    this.grab = { x: event.clientX, y: event.clientY, from: { ...this.line.bob }, speed: { x: 0, y: 0 } };
    this.line.carry({ ...this.line.bob });
    this.wake();
  }

  private onDrag(event: PointerEvent) {
    const { grab } = this;
    if (!grab) return;
    const to = { x: grab.from.x + event.clientX - grab.x, y: grab.from.y + event.clientY - grab.y };
    grab.speed = { x: grab.speed.x * 0.6 + event.movementX * 24, y: grab.speed.y * 0.6 + event.movementY * 24 };
    this.line.carry(to);
    this.wake();
  }

  private onLetGo() {
    if (!this.grab) return;
    const limit = (value: number) => Math.max(-1500, Math.min(1500, value));
    this.line.carry(null, { x: limit(this.grab.speed.x), y: limit(this.grab.speed.y) });
    this.grab = null;
    this.wake();
  }

  private wake() {
    if (this.frame || document.hidden || this.stop.signal.aborted) return;
    this.before = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private sleep() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private tick(now: number) {
    const seconds = Math.min(0.05, Math.max(0, (now - this.before) / 1000));
    this.before = now;
    this.follow();
    this.pullAside(now);
    if (this.calm.matches) this.line.hang(this.line.goal, this.line.length);
    else this.line.advance(seconds);
    this.dust.advance(seconds);
    this.draw();
    const isDone = this.line.isStill && this.dust.isEmpty && !this.pull && !this.isGrowing;
    this.frame = isDone ? 0 : requestAnimationFrame((next) => this.tick(next));
  }

  /** Decides where the string hangs now and how long it is. Near the end of the page the ground comes up to meet the weight. */
  private follow() {
    const { sheet, line, bobHeight } = this;
    const hang = hangAt(sheet.hangs, this.scroll + innerHeight * 0.5);
    if (!hang) return;
    line.goal = hang.x;
    const wanted = this.reach * hang.reach;
    const ground = sheet.ground === null ? Infinity : sheet.ground - this.scroll - bobHeight;
    const length = Math.min(wanted, Math.max(40, ground));
    line.length += (length - line.length) * (ground < wanted ? 1 : 0.14);
    const touches = ground < wanted;
    if (touches) {
      line.velocity.x *= 0.86;
      if (!this.isGrounded && !this.calm.matches) this.dust.puff([{ x: line.bob.x - 14, y: ground + bobHeight }, { x: line.bob.x + 14, y: ground + bobHeight }], 34, 150);
    }
    this.isGrounded = touches;
    this.isGrowing = Math.abs(line.length - length) > 0.3;
  }

  private pullAside(now: number) {
    if (!this.pull) return;
    // A frame can carry a time from just before the click that started the pull.
    const time = Math.max(0, now - this.pull.began);
    const far = Math.min(64, innerWidth * 0.09);
    if (time < 230) return this.line.hold(0.46, -far * Math.min(1, time / 165) ** 1.6);
    this.line.hold(null);
    this.dust.puff(this.line.shape(), 260, 520);
    this.line.push(90);
    this.pull.done();
    this.pull = null;
  }

  private draw() {
    const { canvas, line, parts, scroll } = this;
    // Read all boxes before anything is written. Reading after writing makes the browser lay out the page twice.
    const boxes = this.sheet.splits.map((el) => el.getBoundingClientRect());
    const points = line.shape();
    const xs = points.map((point) => point.x);
    const [left, right] = [Math.min(...xs) - 6, Math.max(...xs) + 6];
    if (this.drawn && this.dust.isEmpty) canvas.clearRect(this.drawn[0], 0, this.drawn[1] - this.drawn[0], innerHeight);
    else canvas.clearRect(0, 0, innerWidth, innerHeight);
    this.drawn = this.dust.isEmpty ? [left, right] : null;

    strokeAlong(canvas, points, this.sheet.bands, scroll);
    this.dust.draw(canvas, (x, y) => {
      const band = this.sheet.bands.find((item) => y + scroll >= item.top && y + scroll < item.bottom);
      return band ? band.dust[x < line.pivot.x ? 0 : 1] : "transparent";
    });

    const { bob, tilt } = line;
    parts.bob.style.transform = `translate3d(${bob.x.toFixed(2)}px, ${bob.y.toFixed(2)}px, 0) rotate(${tilt.toFixed(4)}rad)`;
    cutAlong(this.sheet.splits, boxes, points);
  }
}
