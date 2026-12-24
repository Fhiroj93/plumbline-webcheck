import type { Block } from "@/lib/survey/types";
import { drawBlock } from "./blocks";
import type { Part } from "./layout";
import { Pen } from "./pen";

/**
 * Decides what stands beside what. The HTML does not say where a style sheet puts things, so this
 * follows the most common habits: a picture stands beside the words of its section, and several
 * pictures in a row stand next to each other.
 */
type Row =
  | { kind: "stack"; block: Block }
  | { kind: "pair"; picture: Block; words: Block[]; isPictureFirst: boolean }
  | { kind: "line"; blocks: Block[] };

export interface PlacedRow {
  parts: Part[];
  bottom: number;
}

const isPicture = (block: Block | undefined) => block?.kind === "image" || block?.kind === "media";
const isWords = (block: Block | undefined) => block !== undefined && ["heading", "text", "buttons", "list"].includes(block.kind) && block.align !== "center";
/** A picture this wide fills the whole width on most sites. */
const isBanner = (block: Block) => (block.kind === "image" && (block.ratio ?? 0) > 1.9 && !(parseInt(block.size) < 600)) || (block.kind === "media" && (block.ratio ?? 0) > 1.9);

export function rowsOf(blocks: Block[]): Row[] {
  const rows: Row[] = [];
  let at = 0;
  while (at < blocks.length) {
    const { section } = blocks[at];
    let end = at;
    while (blocks[end]?.section === section) end++;
    rows.push(...rowsOfSection(blocks.slice(at, end)));
    at = end;
  }
  return rows;
}

function rowsOfSection(blocks: Block[]): Row[] {
  const rows: Row[] = [];
  let words: Block[] = [];
  const flush = () => {
    rows.push(...words.map((block): Row => ({ kind: "stack", block })));
    words = [];
  };
  for (let at = 0; at < blocks.length; at++) {
    const block = blocks[at];
    if (isWords(block)) {
      words.push(block);
      continue;
    }
    let end = at;
    while (isPicture(blocks[end])) end++;
    if (end - at > 1) {
      flush();
      rows.push({ kind: "line", blocks: blocks.slice(at, end) });
      at = end - 1;
    } else if (isPicture(block) && !isBanner(block) && words.length) {
      rows.push({ kind: "pair", picture: block, words, isPictureFirst: false });
      words = [];
    } else if (isPicture(block) && !isBanner(block) && isWords(blocks[at + 1])) {
      let last = at + 1;
      while (isWords(blocks[last])) last++;
      rows.push({ kind: "pair", picture: block, words: blocks.slice(at + 1, last), isPictureFirst: true });
      at = last - 1;
    } else {
      flush();
      rows.push({ kind: "stack", block });
    }
  }
  flush();
  return rows;
}

/** The space above a block. Things that belong together stay close. */
function gapAbove(block: Block, above: Block | undefined): number {
  if (!above) return block.kind === "nav" ? 12 : 22;
  if (above.kind === "nav") return block.kind === "nav" ? 8 : block.kind === "heading" ? 24 : 16;
  if (block.section !== above.section) return 25;
  if (above.kind === "heading") return block.kind === "heading" ? 8 : 9;
  return block.kind === "heading" ? 17 : 12;
}

/** How the parts of one drawing are drawn: the size of small labels, and how far pictures are squeezed. */
export interface Hand {
  fine: number;
  squeeze: number;
}

function draw(block: Block, x: number, y: number, w: number, { fine, squeeze }: Hand): Part {
  const pen = new Pen(fine, squeeze);
  const h = Math.max(4, drawBlock(pen, block, { x, y, w }));
  const { from, to } = pen.ink;
  return { id: block.id, box: from < to ? { x: from, y, w: to - from, h } : { x, y, w, h }, shapes: pen.shapes };
}

function stack(blocks: Block[], x: number, from: number, w: number, hand: Hand): { parts: Part[]; bottom: number } {
  let y = from;
  let above: Block | undefined;
  const parts = blocks.map((block) => {
    if (above) y += gapAbove(block, above);
    const part = draw(block, x, y, w, hand);
    y += part.box.h;
    above = block;
    return part;
  });
  return { parts, bottom: y };
}

export function placeRows(rows: Row[], { x, w }: { x: number; w: number }, from: number, hand: Hand): PlacedRow[] {
  let y = from;
  let above: Block | undefined;
  return rows.map((row) => {
    const first = row.kind === "pair" ? row.words[0] : row.kind === "line" ? row.blocks[0] : row.block;
    y += gapAbove(first, above);
    let parts: Part[];
    if (row.kind === "stack") {
      const part = draw(row.block, x, y, w, hand);
      parts = [part];
      above = row.block;
      y += part.box.h;
    } else if (row.kind === "pair") {
      const picture = { w: w * 0.44, x: row.isPictureFirst ? x : x + w * 0.56 };
      const words = { w: w * 0.51, x: row.isPictureFirst ? x + w * 0.49 : x };
      const [side, text] = [draw(row.picture, picture.x, y, picture.w, hand), stack(row.words, words.x, y, words.w, hand)];
      const room = side.box.h - (text.bottom - y);
      const centred = room > 14 ? stack(row.words, words.x, y + room / 2, words.w, hand) : text;
      parts = row.isPictureFirst ? [side, ...centred.parts] : [...centred.parts, side];
      above = row.words.at(-1);
      y = Math.max(y + side.box.h, text.bottom);
    } else {
      const columns = Math.min(4, row.blocks.length === 5 || row.blocks.length === 6 ? 3 : row.blocks.length);
      const gap = 10;
      const cell = (w - gap * (columns - 1)) / columns;
      parts = [];
      for (let at = 0; at < Math.min(row.blocks.length, columns * 2); at += columns) {
        if (at) y += gap;
        const line = row.blocks.slice(at, at + columns).map((block, column) => draw(block, x + column * (cell + gap), y, cell, hand));
        parts.push(...line);
        y += Math.max(...line.map((part) => part.box.h));
      }
      above = row.blocks.at(-1);
    }
    return { parts, bottom: y };
  });
}
