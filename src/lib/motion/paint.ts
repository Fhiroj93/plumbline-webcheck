import type { Point } from "./line";
import type { Band } from "./sheet";

export interface View {
  width: number;
  height: number;
}

/** Draws the string. In every field that it crosses it has the colour of that field. */
export function strokeAlong(canvas: CanvasRenderingContext2D, points: Point[], bands: Band[], scroll: number, view: View) {
  const path = new Path2D();
  points.forEach((point, i) => (i ? path.lineTo(point.x, point.y) : path.moveTo(point.x, point.y)));
  canvas.lineWidth = 2.25;
  canvas.lineJoin = "round";
  for (const band of bands) {
    const [top, bottom] = [Math.max(0, band.top - scroll), Math.min(view.height, band.bottom - scroll)];
    if (bottom <= top) continue;
    canvas.save();
    canvas.beginPath();
    canvas.rect(0, top, view.width, bottom - top);
    canvas.clip();
    canvas.strokeStyle = band.string;
    canvas.stroke(path);
    canvas.restore();
  }
}
