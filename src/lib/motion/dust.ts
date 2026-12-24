/** Chalk dust: specks that fly off a string when it is let go, and a print of the string that stays for a moment. */
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** Seconds left, and how many it had. */
  left: number;
  life: number;
}

const MOST = 420;

export class Dust {
  private specks: Speck[] = [];

  get isEmpty() {
    return this.specks.length === 0;
  }

  /** One puff along a line of points. "force" is how fast the specks fly, in pixels per second. */
  puff(points: { x: number; y: number }[], amount: number, force: number, across: "x" | "y" = "x") {
    for (let i = 0; i < amount; i++) {
      const at = Math.random() * (points.length - 1);
      const [a, b] = [points[Math.floor(at)], points[Math.ceil(at)]];
      const mix = at % 1;
      const away = (Math.random() < 0.5 ? -1 : 1) * force * Math.random() ** 2;
      const along = (Math.random() - 0.5) * force * 0.25;
      const life = 0.35 + Math.random() * 0.75;
      this.specks.push({
        x: a.x + (b.x - a.x) * mix,
        y: a.y + (b.y - a.y) * mix,
        vx: across === "x" ? away : along,
        vy: across === "x" ? along : away,
        size: Math.random() < 0.85 ? 1 + Math.random() : 2 + Math.random() * 1.6,
        left: life,
        life,
      });
    }
    this.specks = this.specks.slice(-MOST);
  }

  advance(seconds: number) {
    const drag = Math.exp(-3.4 * seconds);
    for (const speck of this.specks) {
      speck.left -= seconds;
      speck.vx *= drag;
      speck.vy = speck.vy * drag + 170 * seconds;
      speck.x += speck.vx * seconds;
      speck.y += speck.vy * seconds;
    }
    this.specks = this.specks.filter((speck) => speck.left > 0);
  }

  draw(canvas: CanvasRenderingContext2D, colorAt: (x: number, y: number) => string) {
    for (const { x, y, size, left, life } of this.specks) {
      canvas.globalAlpha = Math.min(1, (left / life) * 1.6);
      canvas.fillStyle = colorAt(x, y);
      canvas.fillRect(x, y, size, size);
    }
    canvas.globalAlpha = 1;
  }
}
