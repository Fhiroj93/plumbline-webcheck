/**
 * The plumb line as real physics, without any drawing.
 *
 * The weight is a point on a string that can pull but not push: it swings, it can be lifted until
 * the string goes slack, and it is caught again when it falls. The string itself is a row of points
 * that follow the wave equation, so it sings after someone plucks it.
 */
export interface Point {
  x: number;
  y: number;
}

const NODES = 40;
const STEP = 1 / 480;
/** One full swing there and back, in seconds. Real plumb bobs of this size take about as long. */
const PERIOD = 2.1;
/** After this many seconds a swing has a third of its width left. */
const SWING_FADE = 1.9;
/** Below this width in pixels a swing also loses up to END pixels per second. Otherwise its last bit would go on for many seconds. */
const SMALL = 14;
const END = 20;
/** The lowest tone of the string, in swings per second, and how fast it fades. High tones fade first. */
const TONE = 4.6;
const TONE_FADE = 0.27;
const HIGH_TONE_LOSS = 0.02;
/** How much of its speed the weight keeps when the string catches it. */
const BOUNCE = 0.22;
const WIDEST = Math.PI / 5;
/** A string that is too long by less than these pixels still looks tight. Otherwise it would bulge each time the nail moves towards the weight. */
const LOOSE = 3;

export class PlumbLine {
  readonly pivot: Point = { x: 0, y: 0 };
  readonly bob: Point = { x: 0, y: 0 };
  readonly velocity: Point = { x: 0, y: 0 };
  /** Sideways distance of every point of the string from the straight line. The two ends never move. */
  readonly wave = new Float32Array(NODES + 1);
  /** The weight turns a little later than the string that holds it. */
  tilt = 0;
  length = 1;
  goal = 0;
  private readonly speed = new Float32Array(NODES + 1);
  private tiltSpeed = 0;
  private pivotSpeed = 0;
  private rest = 0;
  private held: { node: number; offset: number } | null = null;
  private carried: Point | null = null;

  /** Hangs the line still at a place. */
  hang(x: number, length: number) {
    this.pivot.x = this.goal = this.bob.x = x;
    this.length = length;
    this.bob.y = length;
    this.velocity.x = this.velocity.y = this.pivotSpeed = this.tilt = this.tiltSpeed = 0;
    this.wave.fill(0);
    this.speed.fill(0);
  }

  /** Makes the string longer or shorter. A tight string stays tight, so the weight goes along with it. */
  reel(length: number) {
    const { pivot, bob } = this;
    if (Math.hypot(bob.x - pivot.x, bob.y - pivot.y) > this.length - LOOSE) {
      const share = length / this.length;
      bob.x = pivot.x + (bob.x - pivot.x) * share;
      bob.y = pivot.y + (bob.y - pivot.y) * share;
    }
    this.length = length;
  }

  /** Lets the weight fall from the top edge, so that the string catches it. */
  drop() {
    this.bob.x = this.pivot.x + 26;
    this.bob.y = 0;
    this.velocity.x = -60;
    this.velocity.y = 0;
  }

  push(x: number, y = 0) {
    this.velocity.x += x;
    this.velocity.y += y;
  }

  /** Holds the string aside at a height between 0 and 1. Call with null to let it go. */
  hold(at: number | null, offset = 0) {
    this.held = at === null ? null : { node: Math.max(2, Math.min(NODES - 2, Math.round(at * NODES))), offset };
  }

  carry(to: Point | null, throwSpeed?: Point) {
    this.carried = to;
    if (!to && throwSpeed) {
      this.velocity.x = throwSpeed.x;
      this.velocity.y = throwSpeed.y;
    }
  }

  get isCarried() {
    return this.carried !== null;
  }

  /** True when nothing moves enough to be seen, so the drawing can pause. */
  get isStill() {
    if (this.held || this.carried || Math.abs(this.goal - this.pivot.x) > 0.1) return false;
    if (Math.hypot(this.velocity.x, this.velocity.y) > 1.2 || Math.abs(this.bob.x - this.pivot.x) > 0.25) return false;
    return this.wave.every((offset) => Math.abs(offset) < 0.12);
  }

  advance(seconds: number) {
    this.rest += Math.min(seconds, 0.05);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.movePivot();
      this.swing();
      this.vibrate();
      this.turn();
    }
  }

  /** Points along the string from the top to the weight, for drawing. */
  shape(points = 24): Point[] {
    const { pivot, bob } = this;
    const [dx, dy] = [bob.x - pivot.x, bob.y - pivot.y];
    const reach = Math.hypot(dx, dy) || 1;
    // A slack string is longer than the way it has to go, so it hangs in a belly to the side it came from.
    const belly = Math.sqrt(Math.max(0, (this.length - LOOSE) ** 2 - reach ** 2)) * 0.32 * (dx > 0 ? -1 : 1);
    return Array.from({ length: points + 1 }, (_, i) => {
      const along = i / points;
      const offset = this.waveAt(along) + belly * Math.sin(Math.PI * along) * (1 - along * 0.35);
      return { x: pivot.x + dx * along - (dy / reach) * offset * -1, y: pivot.y + dy * along - (dx / reach) * offset };
    });
  }

  private waveAt(along: number): number {
    const place = along * NODES;
    const node = Math.min(NODES - 1, Math.floor(place));
    return this.wave[node] + (this.wave[node + 1] - this.wave[node]) * (place - node);
  }

  /** A spring without overshoot moves the nail along the top edge. The weight follows by itself. */
  private movePivot() {
    const stiffness = 30;
    this.pivotSpeed += ((this.goal - this.pivot.x) * stiffness - this.pivotSpeed * 2 * Math.sqrt(stiffness)) * STEP;
    this.pivot.x += this.pivotSpeed * STEP;
  }

  private swing() {
    const { pivot, bob, velocity, length } = this;
    if (this.carried) {
      velocity.x = (this.carried.x - bob.x) * 22;
      velocity.y = (this.carried.y - bob.y) * 22;
    } else {
      velocity.y += ((4 * Math.PI ** 2 * length) / PERIOD ** 2) * STEP;
      const drag = Math.exp((-2 * STEP) / SWING_FADE);
      velocity.x *= drag;
      velocity.y *= drag;
      this.settle();
    }
    bob.x += velocity.x * STEP;
    bob.y += velocity.y * STEP;

    const [dx, dy] = [bob.x - pivot.x, bob.y - pivot.y];
    const reach = Math.hypot(dx, dy) || 1;
    if (reach <= length) return;
    // The string is tight: put the weight back on its circle and take away the speed that pulls outward.
    const [nx, ny] = [dx / reach, dy / reach];
    bob.x = pivot.x + nx * length;
    bob.y = pivot.y + ny * length;
    const outward = (velocity.x - this.pivotSpeed) * nx + velocity.y * ny;
    if (outward > 0) {
      const taken = outward * (outward > 260 ? 1 + BOUNCE : 1);
      velocity.x -= taken * nx;
      velocity.y -= taken * ny;
    }
    // Nobody wants the weight to fly across the text.
    const angle = Math.atan2(bob.x - pivot.x, bob.y - pivot.y);
    if (!this.carried && Math.abs(angle) > WIDEST) {
      velocity.x *= 0.98;
      velocity.y *= 0.98;
    }
  }

  /** Lets a small swing come to its end. Place and speed shrink together, so it keeps its rhythm and stops exactly below the nail. */
  private settle() {
    const { pivot, bob, velocity } = this;
    const [aside, speed] = [bob.x - pivot.x, velocity.x - this.pivotSpeed];
    const width = Math.hypot(aside, (speed * PERIOD) / (2 * Math.PI));
    const lost = (END / (1 + (width / SMALL) ** 2)) * STEP;
    const kept = width > lost ? 1 - lost / width : 0;
    bob.x = pivot.x + aside * kept;
    velocity.x = this.pivotSpeed + speed * kept;
  }

  private vibrate() {
    const { wave, speed, held } = this;
    const pull = (2 * TONE * NODES * STEP) ** 2;
    const fade = Math.exp(-STEP / TONE_FADE);
    let above = speed[0];
    for (let i = 1; i < NODES; i++) {
      const now = speed[i];
      speed[i] = (now + pull * (wave[i - 1] - 2 * wave[i] + wave[i + 1]) + HIGH_TONE_LOSS * (above - 2 * now + speed[i + 1])) * fade;
      above = now;
    }
    for (let i = 1; i < NODES; i++) wave[i] += speed[i];
    if (held) {
      wave[held.node] = held.offset;
      speed[held.node] = 0;
      // Near a finger the string is a straight line to both ends, not a wave.
      for (let i = 1; i < NODES; i++) {
        const straight = held.offset * (i < held.node ? i / held.node : (NODES - i) / (NODES - held.node));
        wave[i] += (straight - wave[i]) * 0.06;
        speed[i] *= 0.94;
      }
    }
  }

  private turn() {
    const hanging = -Math.atan2(this.bob.x - this.pivot.x, Math.max(1, this.bob.y - this.pivot.y)) - (this.wave[NODES - 1] - this.wave[NODES]) * 0.02;
    this.tiltSpeed += ((hanging - this.tilt) * 420 - this.tiltSpeed * 7) * STEP;
    this.tilt += this.tiltSpeed * STEP;
  }
}
