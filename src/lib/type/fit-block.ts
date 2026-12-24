import { NARROWEST, textWidth, WIDEST, type Weight } from "./fit";

export interface BlockFit {
  /** Type size as a share of the measure: 0.12 means 12% of the width of the column. */
  size: number;
  /** Width axis for each line. */
  widths: number[];
}

/**
 * Sets several lines in one size and stretches each of them until it fills the same measure, like
 * lettering between two dimension marks. The result is a share of the measure, so CSS can scale it
 * to any window and nothing has to be measured in the browser.
 */
export function fitBlock(lines: string[], { weight = 800, largest = 1 }: { weight?: Weight; largest?: number } = {}): BlockFit {
  // Between these two sizes every line can fill the measure. If there is no such size, the longest line decides.
  const least = Math.max(...lines.map((line) => 1 / textWidth(line, WIDEST, weight)));
  const most = Math.min(...lines.map((line) => 1 / textWidth(line, NARROWEST, weight)));
  const size = Math.min(largest, least < most ? least + (most - least) * 0.3 : most);
  return { size, widths: lines.map((line) => widthFor(line, 1 / size, weight)) };
}

/** The setting of the width axis that makes a line this wide, in units of its type size. */
function widthFor(line: string, wanted: number, weight: Weight): number {
  let [low, high] = [NARROWEST as number, WIDEST as number];
  for (let i = 0; i < 16; i++) {
    const middle = (low + high) / 2;
    if (textWidth(line, middle, weight) > wanted) high = middle;
    else low = middle;
  }
  return Math.floor(low * 10) / 10;
}
