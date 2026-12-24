import { fitLine, type Fit } from "./fit";

/** The sentence on the first screen. The middle line is the field for the address. */
export const HERO_LINES = ["Is", "yoursite.com", "straight?"] as const;

/** Largest type size on the first screen: limited by the height of the window, and on phones by its width. */
export const largestLine = (measure: number, windowHeight: number) => Math.min(windowHeight * 0.215, measure * 0.34);

export function fitHero(address: string, measure: number, windowHeight: number): Fit[] {
  const largest = largestLine(measure, windowHeight);
  return [HERO_LINES[0], address || HERO_LINES[1], HERO_LINES[2]].map((line) => fitLine(line, measure, largest));
}
