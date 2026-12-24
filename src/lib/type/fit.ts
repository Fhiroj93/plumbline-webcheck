import { LETTERS, WIDTHS } from "./archivo-widths";

export type Weight = 600 | 800;
const STOPS = [62, 100, 125] as const;
export const NARROWEST = STOPS[0];
export const WIDEST = STOPS[2];

const tables = new Map<string, number[]>();
function table(weight: Weight, stop: (typeof STOPS)[number]): number[] {
  const key = `${weight}/${stop}` as const;
  const known = tables.get(key) ?? (WIDTHS[key].match(/../g) ?? []).map((value) => parseInt(value, 36) / 1000);
  tables.set(key, known);
  return known;
}

/** Letters that Archivo does not have are drawn by another font. This is a careful guess at their width. */
function guess(letter: string): number {
  if (/\p{M}/u.test(letter)) return 0;
  return /[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]|\p{Extended_Pictographic}/u.test(letter) ? 1 : 0.64;
}

/** The width of a text in units of its own type size. */
export function textWidth(text: string, width: number, weight: Weight = 800): number {
  const upper = width > STOPS[1] ? 2 : 1;
  const [from, to] = [STOPS[upper - 1], STOPS[upper]];
  const mix = (Math.min(WIDEST, Math.max(NARROWEST, width)) - from) / (to - from);
  const [narrow, wide] = [table(weight, from), table(weight, to)];
  let sum = 0;
  for (const letter of text) {
    const at = LETTERS.indexOf(letter);
    sum += at === -1 ? guess(letter) : narrow[at] + (wide[at] - narrow[at]) * mix;
  }
  return sum;
}

export interface Fit {
  size: number;
  /** Setting of the width axis, 62 to 125. */
  width: number;
}

/**
 * Makes a line fill a measure, like a heading between two dimension marks. The letters get narrower
 * or wider first. Only when that is not enough does the size change.
 */
export function fitLine(text: string, measure: number, largest: number, { weight = 800, widest = WIDEST, narrowest = NARROWEST }: { weight?: Weight; widest?: number; narrowest?: number } = {}): Fit {
  const needs = (width: number) => textWidth(text, width, weight);
  if (!text || needs(widest) * largest <= measure) return { size: largest, width: widest };
  if (needs(narrowest) * largest >= measure) return { size: measure / needs(narrowest), width: narrowest };
  let [low, high] = [narrowest, widest];
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (needs(middle) * largest > measure) high = middle;
    else low = middle;
  }
  return { size: largest, width: Math.round(low * 10) / 10 };
}

/** Breaks a text into lines that fit a measure at one size and width. Words that are too long get a line of their own. */
export function breakLines(text: string, measure: number, size: number, width: number, weight: Weight = 800, most = 4): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (line && textWidth(longer, width, weight) * size > measure) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  if (lines.length <= most) return lines;
  return [...lines.slice(0, most - 1), `${lines[most - 1]}…`];
}
