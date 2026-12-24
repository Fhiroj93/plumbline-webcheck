import { textWidth, type Weight } from "@/lib/type/fit";

/** The shapes a drawing is made of. Plain data, so it can become SVG on a page or in a file. */
export type Tone = "line" | "soft" | "solid" | "outline";

export type Shape =
  /** Thin lines. "d" is an SVG path. */
  | { kind: "line"; d: string; dashed?: boolean; heavy?: boolean }
  /** Words drawn as short thick strokes. */
  | { kind: "words"; d: string; thick: number }
  | { kind: "area"; x: number; y: number; w: number; h: number; tone: "soft" | "solid" | "paper" }
  | { kind: "text"; x: number; y: number; size: number; width: number; weight: Weight; text: string; length: number; tone: Tone; anchor: "start" | "middle" | "end"; turn?: number };

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Collects shapes for one part of the drawing. */
export class Pen {
  readonly shapes: Shape[] = [];
  /** How far the ink reaches to the right and to the left. The line of a marker ends there. */
  ink = { from: Infinity, to: -Infinity };

  constructor(
    /** Size of the smallest labels. It grows when the drawing is shown small, so that they stay readable. */
    readonly fine = 8.5,
    /** Below 1, pictures are drawn smaller, so that a long page still fits on the sheet. */
    readonly squeeze = 1,
  ) {}

  private reach(from: number, to: number) {
    this.ink = { from: Math.min(this.ink.from, from), to: Math.max(this.ink.to, to) };
  }

  line(d: string, options: { dashed?: boolean; heavy?: boolean } = {}) {
    this.shapes.push({ kind: "line", d, ...options });
  }

  rect({ x, y, w, h }: Box, options: { dashed?: boolean; heavy?: boolean } = {}) {
    this.reach(x, x + w);
    this.line(`M${round(x)} ${round(y)}h${round(w)}v${round(h)}h${round(-w)}z`, options);
  }

  /** The sign for an opening in architectural drawings, used here for pictures. */
  opening(box: Box, isDashed = false) {
    const { x, y, w, h } = box;
    this.shapes.push({ kind: "area", x: round(x), y: round(y), w: round(w), h: round(h), tone: "soft" });
    this.rect(box, { dashed: isDashed });
    this.line(`M${round(x)} ${round(y)}l${round(w)} ${round(h)}M${round(x + w)} ${round(y)}l${round(-w)} ${round(h)}`);
  }

  area(box: Box, tone: "soft" | "solid" | "paper") {
    this.shapes.push({ kind: "area", x: round(box.x), y: round(box.y), w: round(box.w), h: round(box.h), tone });
  }

  /** Strokes at 45 degrees, for everything that is cut through or in the ground. */
  hatch({ x, y, w, h }: Box, gap = 6) {
    let d = "";
    for (let at = gap; at < w + h; at += gap) {
      const from = { x: x + Math.min(at, w), y: y + Math.max(0, at - w) };
      const to = { x: x + Math.max(0, at - h), y: y + Math.min(at, h) };
      d += `M${round(from.x)} ${round(from.y)}L${round(to.x)} ${round(to.y)}`;
    }
    this.line(d);
  }

  /** A dimension line with ticks at both ends. */
  dimension(x: number, y: number, length: number, isUpright = false) {
    const [to, tick] = isUpright ? [`v${round(length)}`, `M${round(x - 3)} ${round(y)}h6m-6 ${round(length)}h6`] : [`h${round(length)}`, `M${round(x)} ${round(y - 3)}v6m${round(length)} -6v6`];
    this.line(`M${round(x)} ${round(y)}${to}${tick}`);
  }

  words(lines: { x: number; y: number; w: number }[], thick = 2.4) {
    if (!lines.length) return;
    this.reach(Math.min(...lines.map((line) => line.x)), Math.max(...lines.map((line) => line.x + line.w)));
    this.shapes.push({ kind: "words", d: lines.map(({ x, y, w }) => `M${round(x)} ${round(y)}h${round(w)}`).join(""), thick });
  }

  /** A narrow label in the smallest size. Returns how wide it became. */
  label(text: string, at: { x: number; y: number; most?: number; tone?: Tone; anchor?: "start" | "middle" | "end"; turn?: number }): number {
    const { most = Infinity, ...rest } = at;
    const length = Math.min(most, textWidth(text, 76, 600) * this.fine);
    this.text(text, { size: this.fine, width: 76, length, tone: "soft", ...rest });
    return length;
  }

  text(text: string, at: { x: number; y: number; size: number; width: number; length: number; weight?: Weight; tone?: Tone; anchor?: "start" | "middle" | "end"; turn?: number }) {
    if (!text) return;
    const start = at.anchor === "end" ? at.x - at.length : at.anchor === "middle" ? at.x - at.length / 2 : at.x;
    if (!at.turn) this.reach(start, start + at.length);
    this.shapes.push({ kind: "text", text, weight: 600, tone: "line", anchor: "start", ...at, x: round(at.x), y: round(at.y), size: round(at.size), length: round(at.length) });
  }
}
