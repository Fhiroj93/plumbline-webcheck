import { BOB } from "@/lib/drawing/bob";
import type { Point } from "./line";

/** The drawing in bob.ts has this size. */
const [WIDE, TALL] = [60, 150];

/**
 * The picture of the weight. It is painted once and then only moved and turned, on the canvas of the
 * string. An element that turns would make the browser put all layers of the page together again, in
 * every frame of a swing.
 */
export class Weight {
  width = 0;
  height = 0;
  private readonly picture = document.createElement("canvas");
  private painted = "";

  /** Takes the size and the colours from the element that can be grabbed. */
  paint(grip: HTMLElement, scale: number) {
    const style = getComputedStyle(grip);
    const color = (name: string) => style.getPropertyValue(name).trim();
    const [body, shade, shine, night, point, edge] = ["--brass", "--brass-deep", "--brass-light", "--night", "--bob-point", "--bob-edge"].map(color);
    [this.width, this.height] = [grip.offsetWidth, grip.offsetHeight];
    // Twice as fine as the screen, so that its edges stay smooth when it turns.
    const unit = (this.height / TALL) * scale * 2;
    const look = [unit, body, shade, shine, night, point, edge].join();
    if (look === this.painted) return;
    this.painted = look;
    this.picture.width = Math.ceil(WIDE * unit);
    this.picture.height = Math.ceil(TALL * unit);
    const pen = this.picture.getContext("2d");
    if (!pen) return;
    const fill = (shape: string, paint: string) => {
      pen.fillStyle = paint;
      pen.fill(new Path2D(shape));
    };
    const stroke = (shape: string, paint: string, width: number, opacity = 1) => {
      pen.strokeStyle = paint;
      pen.lineWidth = width;
      pen.globalAlpha = opacity;
      pen.stroke(new Path2D(shape));
      pen.globalAlpha = 1;
    };
    pen.scale(unit, unit);
    pen.lineJoin = "round";
    fill(BOB.body, body);
    fill(BOB.shade, shade);
    fill(BOB.shine, shine);
    stroke(BOB.knurl, shade, 1.4);
    stroke(BOB.rings, night, 1, 0.55);
    fill(BOB.point, point);
    stroke(BOB.body + BOB.point, edge, 1.5);
  }

  /** How far it reaches to each side of the point where it is tied. */
  reach(tilt: number) {
    return this.width / 2 + Math.abs(Math.sin(tilt)) * this.height + 2;
  }

  draw(canvas: CanvasRenderingContext2D, at: Point, tilt: number) {
    canvas.save();
    canvas.translate(at.x, at.y);
    canvas.rotate(tilt);
    canvas.drawImage(this.picture, -this.width / 2, 0, this.width, this.height);
    canvas.restore();
  }
}
