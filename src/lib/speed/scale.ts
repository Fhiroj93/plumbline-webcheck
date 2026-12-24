import type { SpeedResult } from "./types";

/**
 * Three rulers for the three things people feel. The limits are Google's own: up to "good" is fine,
 * from "poor" on it hurts.
 */
export interface Ruler {
  id: "lcp" | "tbt" | "cls";
  name: string;
  about: string;
  good: number;
  poor: number;
  text(value: number): string;
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const RULERS: Ruler[] = [
  { id: "lcp", name: "Main content is there", about: "How long until the largest thing on the first screen shows. Google calls it LCP.", good: 2500, poor: 4000, text: seconds },
  { id: "tbt", name: "Page is frozen", about: "How long it does not react while it loads. Google calls it TBT.", good: 200, poor: 600, text: (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : seconds(ms)) },
  { id: "cls", name: "Things jump", about: "How much the layout moves by itself. 0 is perfect. Google calls it CLS.", good: 0.1, poor: 0.25, text: (value) => value.toFixed(2).replace(/^0\.00$/, "0") },
];

/** The good limit stands at 40% of every ruler, exactly under the string. The poor limit stands at 70%. */
export const GOOD_AT = 40;
const POOR_AT = 70;

/** Where a value stands on its ruler, from 0 to 100. Values off the scale stop at the end. */
export function placeOn({ good, poor }: Pick<Ruler, "good" | "poor">, value: number): number {
  if (value <= good) return (value / good) * GOOD_AT;
  if (value <= poor) return GOOD_AT + ((value - good) / (poor - good)) * (POOR_AT - GOOD_AT);
  return Math.min(100, POOR_AT + ((value - poor) / (poor * 1.5)) * (100 - POOR_AT));
}

export const wordFor = ({ good, poor }: Pick<Ruler, "good" | "poor">, value: number) => (value <= good ? "good" : value <= poor ? "needs work" : "poor");

export const hasFieldData = ({ field }: SpeedResult) => field !== null && [field.lcp, field.inp, field.cls].some((value) => value !== null);
