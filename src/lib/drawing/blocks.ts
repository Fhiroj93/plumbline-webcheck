import type { Block, GridItem } from "@/lib/survey/types";
import { breakLines, fitLine, textWidth } from "@/lib/type/fit";
import { Pen, type Box } from "./pen";

/**
 * Draws one block of a page into a column and returns how tall it became. Sizes are in units of the
 * sheet, which is 400 wide for a short page and 500 for a long one.
 */
type Place = { x: number; y: number; w: number };

const LETTER = 2;
const ROW = 7.2;
const isSparse = (text: string) => text.trim().length === 0;

/** Text as strokes, with the real length of every word. A 0 starts a new paragraph. */
function paragraph(pen: Pen, words: number[], { x, y, w }: Place, most: number, isCentered = false): number {
  const rows: number[][] = [[]];
  let used = 0;
  for (const word of words) {
    const length = word * LETTER;
    if (word === 0 || (used && used + length > w)) {
      if (rows.length === most) break;
      if (rows.at(-1)?.length) rows.push([]);
      used = 0;
    }
    if (word === 0) continue;
    rows.at(-1)?.push(Math.min(length, w));
    used += length + 2.6;
  }
  const strokes = rows.flatMap((row, index) => {
    const full = row.reduce((sum, length) => sum + length + 2.6, -2.6);
    let at = isCentered ? x + (w - full) / 2 : x;
    return row.map((length) => {
      const stroke = { x: at, y: y + 2 + index * ROW, w: length };
      at += length + 2.6;
      return stroke;
    });
  });
  pen.words(strokes);
  return rows.filter((row) => row.length).length * ROW - 3;
}

const HEADINGS = [
  { size: 34, most: 3, weight: 800 as const },
  { size: 21, most: 2, weight: 800 as const },
  { size: 14, most: 2, weight: 600 as const },
  { size: 11, most: 2, weight: 600 as const },
];

function heading(pen: Pen, text: string, level: number, { x, y, w }: Place, isCentered = false): number {
  const style = HEADINGS[Math.min(level, 4) - 1];
  const least = pen.fine * 1.08;
  // A long heading gets smaller before it gets a fourth line. The width axis does the rest.
  let size = Math.max(style.size, least);
  let lines = breakLines(text, w, size, 92, style.weight, 99);
  while (lines.length > style.most && size > Math.max(least, style.size * 0.55)) {
    size *= 0.9;
    lines = breakLines(text, w, size, 84, style.weight, 99);
  }
  lines = breakLines(text, w, size, 84, style.weight, style.most);
  const longest = lines.reduce((a, b) => (textWidth(b, 84, style.weight) > textWidth(a, 84, style.weight) ? b : a), "");
  const { size: fitted, width } = fitLine(longest, w, size, { weight: style.weight, widest: level === 1 ? 112 : 96 });
  lines.forEach((line, index) =>
    pen.text(line, {
      x: isCentered ? x + w / 2 : x,
      y: y + fitted * (0.76 + index * 0.98),
      size: fitted,
      width,
      weight: style.weight,
      length: Math.min(w, textWidth(line, width, style.weight) * fitted),
      anchor: isCentered ? "middle" : "start",
      tone: "solid",
    }),
  );
  return fitted * (0.98 * lines.length - 0.1);
}

function buttonRow(pen: Pen, labels: string[], { x, y, w }: Place, isCentered: boolean): number {
  const { fine } = pen;
  const h = fine * 2;
  const sizes = labels.slice(0, 3).map((label) => Math.min(w, textWidth(label, 80, 600) * fine + fine * 2));
  let at = isCentered ? x + (w - sizes.reduce((sum, size) => sum + size + 8, -8)) / 2 : x;
  sizes.forEach((size, index) => {
    if (at + size > x + w + 0.5) return;
    if (index === 0) pen.area({ x: at, y, w: size, h }, "solid");
    pen.rect({ x: at, y, w: size, h });
    pen.text(labels[index], { x: at + size / 2, y: y + fine * 1.36, size: fine, width: 80, length: size - fine * 2, anchor: "middle", tone: index === 0 ? "outline" : "line" });
    at += size + 8;
  });
  return h;
}

function picture(pen: Pen, box: Box, hasSize: boolean, label: string): number {
  pen.opening(box, !hasSize);
  const { fine } = pen;
  const length = textWidth(label, 76, 600) * fine;
  if (!label || box.w < length + 30) return box.h;
  const y = box.y + box.h + fine * 0.8;
  pen.dimension(box.x, y, box.w);
  pen.area({ x: box.x + (box.w - length) / 2 - 4, y: y - fine * 0.5, w: length + 8, h: fine }, "paper");
  pen.label(label, { x: box.x + box.w / 2, y: y + fine * 0.36, anchor: "middle" });
  return box.h + fine * 1.3;
}

function gridCell(pen: Pen, item: GridItem, { x, y, w }: Place): number {
  let down = 0;
  if (item.ratio !== undefined) {
    const h = Math.min(w * 1.2 * pen.squeeze, Math.max(12, w / (item.ratio ?? 1.5)));
    pen.opening({ x, y, w: Math.min(w, Math.max(w * 0.6, h * (item.ratio ?? 1.5))), h }, item.ratio === null);
    down += h + 6;
  }
  if (!isSparse(item.heading)) down += heading(pen, item.heading, 4, { x, y: y + down, w }) + 5;
  // The words of a card are only counted, so their strokes follow a fixed rhythm.
  if (item.words) down += paragraph(pen, Array.from({ length: Math.min(item.words, 28) }, (_, i) => [4, 7, 3, 6, 9, 5][(i + item.words) % 6]), { x, y: y + down, w: Math.min(w, 190) }, item.ratio === undefined ? 3 : 2) + 2;
  return down;
}

function grid(pen: Pen, block: Extract<Block, { kind: "grid" }>, { x, y, w }: Place): number {
  const columns = Math.min(block.columns, block.count);
  const gap = columns > 4 ? 7 : 11;
  const cell = (w - gap * (columns - 1)) / columns;
  let down = 0;
  const rows = Math.min(columns === 1 ? 4 : 2, Math.ceil(block.items.length / columns));
  for (let row = 0; row < rows; row++) {
    const heights = block.items.slice(row * columns, (row + 1) * columns).map((item, column) => gridCell(pen, item, { x: x + column * (cell + gap), y: y + down, w: cell }));
    down += Math.max(...heights) + (row < rows - 1 ? 9 : 0);
  }
  const left = block.count - rows * columns;
  if (left > 0) {
    pen.label(`and ${left} more`, { x, y: y + down + pen.fine });
    down += pen.fine * 1.3;
  }
  return down;
}

function form(pen: Pen, block: Extract<Block, { kind: "form" }>, { x, y, w }: Place): number {
  const isOneLine = block.fields.length === 1;
  const field = Math.min(w, isOneLine ? w * 0.6 : w * 0.72);
  const rows = block.fields.slice(0, 4);
  const [h, step] = [pen.fine * 2, pen.fine * 2 + 5];
  rows.forEach((name, index) => {
    pen.rect({ x, y: y + index * step, w: field, h });
    pen.label(name, { x: x + pen.fine * 0.7, y: y + index * step + pen.fine * 1.34, most: field - pen.fine * 1.4 });
  });
  if (!block.button) return rows.length * step - 5;
  const place = isOneLine ? { x: x + field + 8, y, w: w - field - 8 } : { x, y: y + rows.length * step, w };
  return (isOneLine ? 0 : rows.length * step) + buttonRow(pen, [block.button], place, false);
}

function table(pen: Pen, block: Extract<Block, { kind: "table" }>, { x, y, w }: Place): number {
  const rows = Math.min(8, block.rows);
  const columns = Math.min(6, block.columns);
  const step = 11;
  let d = "";
  for (let row = 0; row <= rows; row++) d += `M${x} ${(y + row * step).toFixed(1)}h${w.toFixed(1)}`;
  pen.line(d);
  pen.words(Array.from({ length: rows * columns }, (_, i) => ({ x: x + (i % columns) * (w / columns) + 1, y: y + Math.floor(i / columns) * step + 5.6, w: (w / columns) * (0.3 + 0.12 * ((i * 7) % 4)) })), 2.2);
  if (block.rows <= rows) return rows * step;
  pen.label(`and ${block.rows - rows} more rows`, { x, y: y + rows * step + pen.fine });
  return rows * step + pen.fine * 1.3;
}

function list(pen: Pen, block: Extract<Block, { kind: "list" }>, { x, y, w }: Place): number {
  const columns = block.items.length > 7 ? 2 : 1;
  const rows = Math.min(6, Math.ceil(block.items.length / columns));
  const strokes: { x: number; y: number; w: number }[] = [];
  let bullets = "";
  block.items.slice(0, rows * columns).forEach((words, index) => {
    const [left, top] = [x + Math.floor(index / rows) * (w / columns), y + (index % rows) * 9 + 2];
    bullets += `M${left.toFixed(1)} ${top.toFixed(1)}h3`;
    strokes.push({ x: left + 8, y: top, w: Math.min(w / columns - 16, Math.max(8, words * 11)) });
  });
  pen.line(bullets);
  pen.words(strokes);
  return rows * 9 - 4;
}

function nav(pen: Pen, block: Extract<Block, { kind: "nav" }>, { x, y, w }: Place): number {
  const { fine } = pen;
  const size = fine * 1.24;
  const brand = Math.min(w * 0.45, textWidth(block.brand, 92, 800) * size);
  pen.text(block.brand, { x, y: y + size * 0.86, size, width: 92, weight: 800, length: brand, tone: "solid" });
  const sizes = block.labels.map((label) => textWidth(label, 76, 600) * fine);
  const gap = fine * 1.1;
  const from = brand ? x + brand + gap * 1.6 : x;
  let fitting = 0;
  let used = 0;
  while (fitting < sizes.length && used + sizes[fitting] <= x + w - from) used += sizes[fitting++] + gap;
  let at = brand ? x + w - used + gap : x;
  block.labels.slice(0, fitting).forEach((label, index) => {
    pen.label(label, { x: at, y: y + size * 0.84, tone: "line" });
    at += sizes[index] + gap;
  });
  pen.line(`M${x} ${(y + size * 1.5).toFixed(1)}h${w.toFixed(1)}`);
  return size * 1.5;
}

function footer(pen: Pen, block: Extract<Block, { kind: "footer" }>, { x, y, w }: Place): number {
  pen.line(`M${x} ${y.toFixed(1)}h${w.toFixed(1)}`);
  const columns = Math.max(1, block.columns.length);
  const strokes = block.columns.flatMap((size, column) => Array.from({ length: Math.min(4, size) }, (_, row) => ({ x: x + column * (w / columns), y: y + 9 + row * 7, w: Math.min(w / columns - 10, 20 + ((row * 13 + column * 7) % 22)) })));
  pen.words(strokes, 2.2);
  return 10 + Math.max(1, Math.min(4, Math.max(0, ...block.columns))) * 7;
}

export function drawBlock(pen: Pen, block: Block, place: Place): number {
  const { x, y, w } = place;
  const isCentered = block.align === "center";
  switch (block.kind) {
    case "nav":
      return nav(pen, block, place);
    case "heading":
      return heading(pen, block.text, block.level, place, isCentered);
    case "text":
      return paragraph(pen, block.words, isCentered ? { x: x + w * 0.12, y, w: w * 0.76 } : { x, y, w: Math.min(w, 292) }, 5, isCentered);
    case "image":
    case "media": {
      const ratio = block.ratio ?? (block.kind === "media" ? 16 / 9 : 1.9);
      // Small pictures stay small: half a unit for every pixel the page gives them.
      const widest = Math.min(w, block.kind === "image" && parseInt(block.size) ? Math.max(30, parseInt(block.size) / 2) : w);
      const h = Math.min((ratio > 1.9 ? 176 : 142) * pen.squeeze, Math.max(8, widest / ratio));
      const across = Math.min(widest, h * ratio);
      const box = { x: isCentered ? x + (w - across) / 2 : x, y, w: across, h };
      if (block.kind === "image") return picture(pen, box, block.ratio !== null, block.size);
      pen.rect(box, { dashed: block.ratio === null });
      const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
      if (block.type === "video") pen.line(`M${(cx - 8).toFixed(1)} ${(cy - 10).toFixed(1)}l18 10l-18 10z`);
      else pen.rect({ x: box.x + 5, y: box.y + 5, w: Math.max(2, box.w - 10), h: Math.max(2, box.h - 10) });
      return box.h;
    }
    case "list":
      return list(pen, block, place);
    case "grid":
      return grid(pen, block, place);
    case "form":
      return form(pen, block, place);
    case "buttons":
      return buttonRow(pen, block.labels, place, isCentered);
    case "table":
      return table(pen, block, place);
    case "code": {
      const rows = Math.min(7, block.lines);
      pen.rect({ x, y, w, h: rows * 7 + 9 });
      pen.words(Array.from({ length: rows }, (_, i) => ({ x: x + 8 + ((i * 5) % 3) * 9, y: y + 8 + i * 7, w: 40 + ((i * 37) % 120) })), 2.2);
      return rows * 7 + 9;
    }
    case "footer":
      return footer(pen, block, place);
  }
}
