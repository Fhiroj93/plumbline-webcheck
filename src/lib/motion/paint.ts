import type { Point } from "./line";
import type { Band } from "./sheet";

/** Draws the string. In every field that it crosses it has the colour of that field. */
export function strokeAlong(canvas: CanvasRenderingContext2D, points: Point[], bands: Band[], scroll: number) {
  const path = new Path2D();
  points.forEach((point, i) => (i ? path.lineTo(point.x, point.y) : path.moveTo(point.x, point.y)));
  canvas.lineWidth = 2.25;
  canvas.lineJoin = "round";
  for (const band of bands) {
    const [top, bottom] = [Math.max(0, band.top - scroll), Math.min(innerHeight, band.bottom - scroll)];
    if (bottom <= top) continue;
    canvas.save();
    canvas.beginPath();
    canvas.rect(0, top, innerWidth, bottom - top);
    canvas.clip();
    canvas.strokeStyle = band.string;
    canvas.stroke(path);
    canvas.restore();
  }
}

/** Cuts the right-hand layers along the string. Below the weight the cut goes on in the same direction. */
export function cutAlong(layers: HTMLElement[], boxes: DOMRect[], points: Point[]) {
  const [above, end] = [points[points.length - 4], points[points.length - 1]];
  const slope = (end.x - above.x) / Math.max(1, end.y - above.y);
  const below = { x: end.x + slope * (innerHeight * 1.2 - end.y), y: innerHeight * 1.2 };
  for (const [index, layer] of layers.entries()) {
    const box = boxes[index];
    if (box.bottom < -20 || box.top > innerHeight + 20) continue;
    const outline = [{ x: points[0].x, y: -innerHeight }, ...points, below].map(({ x, y }) => `${(x - box.left).toFixed(1)}px ${(y - box.top).toFixed(1)}px`);
    const right = box.width + 400;
    layer.style.clipPath = `polygon(${outline.join(",")},${right}px ${(below.y - box.top).toFixed(1)}px,${right}px ${-innerHeight - box.top}px)`;
  }
}
