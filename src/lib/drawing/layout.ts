import type { FileFact, Outline, PageSummary, Pin } from "@/lib/survey/types";
import { bytesText, count as countOf, countText, timeText } from "@/lib/numbers";
import { fitLine, textWidth } from "@/lib/type/fit";
import { Pen, type Box, type Shape } from "./pen";
import { placeRows, rowsOf } from "./rows";

/**
 * Turns the outline of a real page into an elevation: the drawing an architect makes of a front wall.
 * The title is the roof, the blocks of the page are the wall, its files are the course of stones it
 * stands on, and the server is the foundation in the ground.
 */
export interface Part {
  /** The number of a block, or the name of one of the fixed parts. */
  id: Pin | "sheet" | "measure" | "break";
  box: Box;
  shapes: Shape[];
}

export interface Drawing {
  parts: Part[];
  /** The page itself, from the roof to the ground. The space around it is for measurements and markers. */
  width: number;
  ground: number;
  /** Everything, with the space for markers on both sides and the foundation below. */
  view: Box;
  /** Pages that read from right to left are drawn mirrored. Text is never mirrored. */
  isMirrored: boolean;
  /** Blocks that did not fit on the sheet. */
  leftOut: number;
}

export interface DrawingInput {
  outline: Outline;
  page?: PageSummary;
  files?: FileFact[];
}

export const LANE = 46;
const STONES = 15;
const FOUNDATION = 42;
const MARGIN = 20;
interface Scale {
  width: number;
  squeeze: number;
}
/** Tried in this order, until the whole page fits: a wider sheet first, then smaller pictures. Phones get a narrower sheet. */
function scalesFor(across: number): Scale[] {
  const widths = [400, 440, 480, 520, 560, 600].filter((width) => across > 460 || width <= 480);
  return [...widths.map((width) => ({ width, squeeze: 1 })), ...[0.8, 0.62, 0.46].map((squeeze) => ({ width: widths[widths.length - 1], squeeze }))];
}

/** A zigzag across the sheet says that a piece of the wall is not drawn. */
function breakLine(width: number, y: number, leftOut: number, fine: number): Part {
  const pen = new Pen(fine);
  const middle = width / 2;
  pen.line(`M-6 ${y}H${middle - 12}l6 -7l12 14l6 -7H${width + 6}`);
  pen.label(`${leftOut} more ${leftOut === 1 ? "part" : "parts"} not drawn`, { x: MARGIN, y: y - fine * 0.6 });
  return { id: "break", box: { x: MARGIN, y: y - 12, w: width - MARGIN * 2, h: 20 }, shapes: pen.shapes };
}

function emptySheet(width: number, top: number, height: number): Part {
  const pen = new Pen();
  const box = { x: MARGIN, y: top + 20, w: width - MARGIN * 2, h: height - 40 };
  pen.rect(box, { dashed: true });
  pen.line(`M${box.x} ${box.y}l${box.w} ${box.h}M${box.x + box.w} ${box.y}l${-box.w} ${box.h}`, { dashed: true });
  const words = ["Empty until", "JavaScript runs"];
  pen.area({ x: width / 2 - 108, y: top + height / 2 - 34, w: 216, h: 62 }, "paper");
  words.forEach((line, index) => pen.text(line, { x: width / 2, y: top + height / 2 - 8 + index * 26, size: 25, width: 88, weight: 800, length: textWidth(line, 88, 800) * 25, anchor: "middle", tone: "solid" }));
  return { id: "break", box, shapes: pen.shapes };
}

const roofHeight = (fine: number) => Math.round(fine * 2.5);

function roof(outline: Outline, width: number, fine: number): Part {
  const pen = new Pen(fine);
  const h = roofHeight(fine);
  pen.rect({ x: -5, y: 0, w: width + 10, h });
  const address = outline.address.length > 34 ? `${outline.address.slice(0, 33)}…` : outline.address;
  const taken = pen.label(address, { x: width - 6, y: h * 0.64, most: width * 0.42, anchor: "end" });
  const title = outline.title || "This page has no title";
  const room = width - taken - 30;
  const size = fine * 1.28;
  const { width: stretch, size: fitted } = fitLine(title, room, size, { weight: 600, widest: 100 });
  // A title that would become too small to read is cut, like in a browser tab.
  const shown = fitted < fine ? `${title.slice(0, Math.max(3, Math.floor((title.length * fitted) / fine) - 1)).trimEnd()}…` : title;
  const at = Math.max(fine, fitted);
  pen.text(shown, { x: 8, y: h * 0.66, size: at, width: stretch, length: Math.min(room, textWidth(shown, stretch, 600) * at), tone: outline.title ? "solid" : "soft" });
  return { id: "head", box: { x: -5, y: 0, w: width + 10, h }, shapes: pen.shapes };
}

/** One stone for every file, as wide as the file is heavy. */
function stones(files: FileFact[], width: number, y: number): Part {
  const pen = new Pen();
  const heaviest = [...files].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0)).slice(0, 44);
  const total = heaviest.reduce((sum, file) => sum + (file.bytes ?? 0), 0);
  const least = 3.4;
  const spare = width - heaviest.length * least;
  pen.rect({ x: 0, y, w: width, h: STONES });
  let [x, joints] = [0, ""];
  for (const file of heaviest) {
    const w = least + (total ? (spare * (file.bytes ?? 0)) / total : spare / heaviest.length);
    if (x > 0) joints += `M${x.toFixed(1)} ${y}v${STONES}`;
    if (file.kind === "script") pen.hatch({ x: x + 0.5, y: y + 0.5, w: Math.max(0, w - 1), h: STONES - 1 }, 4.5);
    x += w;
  }
  if (joints) pen.line(joints);
  return { id: "files", box: { x: 0, y, w: width, h: STONES }, shapes: pen.shapes };
}

/** The part in the ground. Its label stands on the left, because the weight hangs in front of the middle. */
function foundation(page: PageSummary | undefined, width: number, y: number, fine: number): Part {
  const pen = new Pen(fine);
  const [top, bottom] = [14, 32];
  pen.hatch({ x: bottom, y, w: width - bottom * 2, h: FOUNDATION }, 7);
  pen.line(`M${top} ${y}l${bottom - top} ${FOUNDATION}H${width - bottom}l${bottom - top} ${-FOUNDATION}`);
  if (page) {
    const words = [page.server.slice(0, 18), page.protocol, timeText(page.waitMs)].filter(Boolean).join(", ");
    const length = Math.min(width * 0.36, textWidth(words, 76, 600) * fine);
    pen.area({ x: bottom + 4, y: y + FOUNDATION / 2 - fine * 0.8, w: length + 14, h: fine * 1.6 }, "paper");
    pen.label(words, { x: bottom + 11, y: y + FOUNDATION / 2 + fine * 0.35, most: length, tone: "line" });
  }
  return { id: "server", box: { x: top, y, w: width - top * 2, h: FOUNDATION }, shapes: pen.shapes };
}

/** The height of the wall with its real measures: how much HTML it is and how many elements. */
function measure(outline: Outline, page: PageSummary | undefined, width: number, from: number, to: number, fine: number): Part {
  const pen = new Pen(fine);
  pen.dimension(-14, from, to - from, true);
  const words = [page && `${bytesText(page.bytes)} of HTML`, countOf(outline.elements, "element")].filter(Boolean).join(", ");
  const length = textWidth(words, 76, 600) * fine;
  const middle = from + (to - from) * 0.5;
  pen.area({ x: -14 - fine * 0.6, y: middle - length / 2 - 5, w: fine * 1.2, h: length + 10 }, "paper");
  pen.label(words, { x: -14 + fine * 0.34, y: middle, anchor: "middle", tone: "line", turn: -90 });
  return { id: "measure", box: { x: -20, y: from, w: 12, h: to - from }, shapes: pen.shapes };
}

function sheet(width: number, top: number, bottom: number): Part {
  const pen = new Pen();
  pen.line(`M0 ${top}V${bottom}M${width} ${top}V${bottom}`, { heavy: true });
  return { id: "sheet", box: { x: 0, y: 0, w: width, h: bottom }, shapes: pen.shapes };
}

/** The place for a drawing: how many times higher than wide it is, and how many pixels wide. */
export interface Frame {
  tall: number;
  across: number;
}

/** The smallest label anyone has to read, in pixels on the screen. */
const READABLE = 9.6;

export function layoutDrawing({ outline, page, files = [] }: DrawingInput, { tall, across }: Frame = { tall: 1.35, across: 640 }): Drawing {
  const footer = outline.blocks.at(-1)?.kind === "footer" ? outline.blocks.at(-1) : undefined;
  const most = (width: number) => Math.max(260, (width + LANE * 2) * tall - FOUNDATION - STONES - 6);
  const fineFor = (width: number) => Math.min(18, Math.max(8.5, (READABLE * (width + LANE * 2)) / across));
  const rows = rowsOf(outline.blocks);
  const place = ({ width, squeeze }: Scale, some = rows, from = roofHeight(fineFor(width))) => placeRows(some, { x: MARGIN, w: width - MARGIN * 2 }, from, { fine: fineFor(width), squeeze });
  const scales = scalesFor(across);
  const scale = scales.find((item) => (place(item).at(-1)?.bottom ?? 0) + 14 <= most(item.width)) ?? scales[scales.length - 1];
  const { width } = scale;
  const fine = fineFor(width);
  const top = roofHeight(fine);

  let placed = place(scale);
  let bottom = Math.max((placed.at(-1)?.bottom ?? 0) + 14, Math.min(most(width), 300));
  let leftOut = outline.dropped;
  const extra: Part[] = [];

  if (!outline.blocks.length) {
    bottom = Math.min(most(width), 430);
    extra.push(emptySheet(width, top, bottom - top));
  } else if (bottom > most(width) || outline.dropped) {
    // Too long for the sheet: draw the top of the page and its end, with a break line in between.
    const last = footer && rowsOf([footer]);
    const end = last ? place(scale, last, 0)[0].bottom : 0;
    const limit = most(width) - fine * 2 - 26 - end;
    const keep = Math.max(1, placed.filter((row) => row.bottom <= limit && row.parts[0].id !== footer?.id).length);
    placed = placed.slice(0, keep);
    const at = Math.round(placed[keep - 1].bottom + fine * 1.8 + 10);
    leftOut += outline.blocks.length - placed.reduce((sum, row) => sum + row.parts.length, 0) - (footer ? 1 : 0);
    if (leftOut) extra.push(breakLine(width, at, leftOut, fine));
    bottom = at + 14;
    if (last) {
      placed.push(...place(scale, last, at - 8));
      bottom = placed[placed.length - 1].bottom + 14;
    }
  }

  bottom = Math.round(bottom);
  const ground = bottom + STONES;
  const parts = [sheet(width, top, bottom), roof(outline, width, fine), measure(outline, page, width, 0, ground, fine), ...placed.flatMap((row) => row.parts), ...extra, stones(files, width, bottom), foundation(page, width, ground, fine)];

  return {
    parts: outline.rightToLeft ? parts.map((part) => mirror(part, width)) : parts,
    width,
    ground,
    view: { x: -LANE, y: -6, w: width + LANE * 2, h: ground + FOUNDATION + 8 },
    isMirrored: outline.rightToLeft,
    leftOut,
  };
}

/** Lines are mirrored when they are shown. Text and boxes are moved here, so that words stay readable. */
function mirror(part: Part, width: number): Part {
  const flip = { start: "end", end: "start", middle: "middle" } as const;
  return {
    ...part,
    box: { ...part.box, x: width - part.box.x - part.box.w },
    shapes: part.shapes.map((shape) => (shape.kind === "text" ? { ...shape, x: Math.round((width - shape.x) * 10) / 10, anchor: flip[shape.anchor] } : shape)),
  };
}

/** What the drawing shows, for people who cannot see it. */
export function describeDrawing({ outline, page }: DrawingInput): string {
  if (!outline.blocks.length) return `Drawing of ${outline.address}: the page is empty until its JavaScript runs.`;
  const headings = outline.blocks.flatMap((block) => (block.kind === "heading" ? [block.text] : []));
  const counts = [`${countText(outline.words)} words`, `${countText(outline.links)} links`, `${countText(outline.images)} images`, ...(page ? [`${bytesText(page.bytes)} of HTML`] : [])].join(", ");
  return `Drawing of ${outline.address}, made from its real parts: ${counts}. ${headings.length ? `Headings from the top: ${headings.slice(0, 6).join("; ")}.` : "It has no headings."}`;
}
