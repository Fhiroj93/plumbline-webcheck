import { Cut } from "./cut";
import { Dust } from "./dust";
import { Hand } from "./hand";
import { PlumbLine, type Point } from "./line";
import { strokeAlong, type View } from "./paint";
import { hangAt, readSheet, type Sheet } from "./sheet";
import { Weight } from "./weight";

/**
 * Puts the plumb line on the page: draws the string, moves the weight, cuts the fields along the
 * string, and turns scrolling, touching and dragging into forces. It sleeps as soon as nothing moves.
 */
/** A page that moves by more pixels than this in one frame is too fast to aim at anything on it. */
const FAST = 40;
/** The page counts as fast for this many milliseconds longer, because a wheel moves it in steps. */
const FAST_FOR = 100;

interface Parts {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  /** An empty box over the weight, for the pointer. */
  grip: HTMLElement;
}

export class PlumbView {
  private readonly line = new PlumbLine();
  private readonly dust = new Dust();
  private readonly weight = new Weight();
  private readonly hand = new Hand(this.line, () => this.wake());
  private readonly canvas: CanvasRenderingContext2D;
  private readonly stop = new AbortController();
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Kept, because asking the page for it in the middle of a frame makes the browser lay it out twice. */
  private view: View = { width: innerWidth, height: innerHeight };
  private readonly sizes: ResizeObserver;
  /** The string has another colour in the other theme. */
  private readonly theme = new MutationObserver(() => this.measure(false));
  private sheet: Sheet = { bands: [], hangs: [], splits: [], ground: null };
  private cuts: Cut[] = [];
  private gripAt: Point = { x: -1000, y: 0 };
  private frame = 0;
  private before = 0;
  private drawn: [number, number] | null = null;
  private scroll = 0;
  /** When the page was last moving fast, and whether we keep the pointer away from it. */
  private lastFast = -Infinity;
  private isShielded = false;
  private isGrounded = false;
  /** True while the string gets longer or shorter. */
  private isGrowing = false;
  /** Runs while the string is being pulled aside for a snap. */
  private pull: { began: number; done: () => void } | null = null;

  constructor(private readonly parts: Parts) {
    this.canvas = parts.canvas.getContext("2d") as CanvasRenderingContext2D;
    const { signal } = this.stop;
    const passive = { passive: true, signal };
    addEventListener("scroll", () => this.wake(), passive);
    addEventListener("resize", () => this.measure(true), passive);
    document.addEventListener("visibilitychange", () => (document.hidden ? this.sleep() : this.wake()), { signal });
    const { hand } = this;
    addEventListener("pointermove", (event) => !this.calm.matches && !this.pull && hand.move(event), passive);
    parts.grip.addEventListener("pointerdown", (event) => !this.calm.matches && hand.take(event), { signal });
    parts.grip.addEventListener("pointermove", (event) => hand.drag(event), { signal });
    for (const end of ["pointerup", "pointercancel"] as const) parts.grip.addEventListener(end, () => hand.letGo(), { signal });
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
    this.shield(false);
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
    return this.view.height - this.weight.height - (this.view.width < 700 ? 14 : 26);
  }

  private measure(isNew: boolean) {
    const { canvas } = this.parts;
    const scale = Math.min(2, devicePixelRatio || 1);
    this.view = { width: innerWidth, height: innerHeight };
    const [across, down] = [Math.round(this.view.width * scale), Math.round(this.view.height * scale)];
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
      this.canvas.setTransform(scale, 0, 0, scale, 0, 0);
      this.drawn = null;
    }
    this.sheet = readSheet();
    this.cuts = this.sheet.splits.map((layer) => new Cut(layer));
    this.weight.paint(this.parts.grip, scale);
    const hang = this.hang();
    if (isNew && hang) this.line.hang(hang.x, this.reach * hang.reach);
    this.wake();
  }

  /** The section in the middle of the window decides where the string hangs. */
  private hang() {
    return hangAt(this.sheet.hangs, this.scroll + this.view.height * 0.5);
  }

  /** Runs once in a frame and not in the scroll event, so that the page is read once and before anything is written. */
  private feelScroll(now: number) {
    const moved = window.scrollY - this.scroll;
    if (Math.abs(moved) > FAST) this.lastFast = now;
    this.shield(now - this.lastFast < FAST_FOR);
    if (!moved) return;
    this.scroll = window.scrollY;
    // The page drags a little air along. Pushing with the swing, never against it, feels natural.
    const side = Math.sign(this.line.velocity.x) || (moved > 0 ? 1 : -1);
    if (!this.calm.matches) this.line.push(side * Math.min(70, Math.abs(moved) * 1.1), 0);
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
    this.feelScroll(now);
    this.follow();
    this.pullAside(now);
    if (this.calm.matches) this.line.hang(this.line.goal, this.line.length);
    else this.line.advance(seconds);
    this.dust.advance(seconds);
    const isDone = this.line.isStill && this.dust.isEmpty && !this.pull && !this.isGrowing && !this.isShielded;
    this.draw(isDone);
    this.frame = isDone ? 0 : requestAnimationFrame((next) => this.tick(next));
  }

  /** While the page flies by, this layer catches the pointer. Otherwise every row that passes would light up and go out again. */
  private shield(isOn: boolean) {
    if (isOn === this.isShielded) return;
    this.isShielded = isOn;
    this.parts.root.style.pointerEvents = isOn ? "auto" : "";
  }

  /** Decides where the string hangs now and how long it is. Near the end of the page the ground comes up to meet the weight. */
  private follow() {
    const { sheet, line } = this;
    const bobHeight = this.weight.height;
    const hang = this.hang();
    if (!hang) return;
    line.goal = hang.x;
    const wanted = this.reach * hang.reach;
    const ground = sheet.ground === null ? Infinity : sheet.ground - this.scroll - bobHeight;
    const length = Math.min(wanted, Math.max(40, ground));
    line.reel(line.length + (length - line.length) * (ground < wanted ? 1 : 0.14));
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
    const far = Math.min(64, this.view.width * 0.09);
    if (time < 230) return this.line.hold(0.46, -far * Math.min(1, time / 165) ** 1.6);
    this.line.hold(null);
    this.dust.puff(this.line.shape(), 260, 520);
    this.line.push(90);
    this.pull.done();
    this.pull = null;
  }

  private draw(isLast: boolean) {
    const { canvas, line, scroll, view, weight } = this;
    const { bob, tilt } = line;
    for (const cut of this.cuts) cut.look();
    const points = line.shape();
    const xs = points.map((point) => point.x);
    const side = weight.reach(tilt);
    const [left, right] = [Math.min(...xs, bob.x - side) - 6, Math.max(...xs, bob.x + side) + 6];
    if (this.drawn && this.dust.isEmpty) canvas.clearRect(this.drawn[0], 0, this.drawn[1] - this.drawn[0], view.height);
    else canvas.clearRect(0, 0, view.width, view.height);
    this.drawn = this.dust.isEmpty ? [left, right] : null;

    strokeAlong(canvas, points, this.sheet.bands, scroll, view);
    this.dust.draw(canvas, (x, y) => {
      const band = this.sheet.bands.find((item) => y + scroll >= item.top && y + scroll < item.bottom);
      return band ? band.dust[x < line.pivot.x ? 0 : 1] : "transparent";
    });
    weight.draw(canvas, bob, tilt);
    for (const cut of this.cuts) cut.along(points, view.height);
    this.moveGrip({ x: bob.x - (Math.sin(tilt) * weight.height) / 2, y: bob.y }, isLast);
  }

  /** Nobody sees the grip, and moving an element costs more than painting the whole line. So it only follows when the weight has left it by a third. */
  private moveGrip(to: Point, isLast: boolean) {
    const isNear = Math.hypot(to.x - this.gripAt.x, to.y - this.gripAt.y) < this.weight.width / 3;
    if (!isLast && (isNear || this.isShielded)) return;
    this.gripAt = to;
    this.parts.grip.style.transform = `translate(${to.x.toFixed(1)}px, ${to.y.toFixed(1)}px)`;
  }
}
