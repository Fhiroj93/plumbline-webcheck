import type { AreaId } from "@/data/areas";
import { shorten, type El, type HtmlPage } from "@/lib/html/page";
import type { Facts } from "@/lib/survey/facts";
import type { Evidence, Pin, Severity, Snippet } from "@/lib/survey/types";

export interface Problem {
  state: "problem";
  title: string;
  evidence: Evidence[];
  /** How many places have the problem. Defaults to the number of evidence items. */
  count?: number;
  /** Overrides the usual severity of the check. */
  severity?: Severity;
  fix: string;
  snippet?: Snippet;
  doubt?: string;
  /** The first element of the problem, used to pin it on the drawing. */
  at?: El;
  pin?: Exclude<Pin, number>;
}

export type Outcome = { state: "pass"; note?: string } | { state: "skip"; reason: string } | Problem;

/** One check: a small function that reads the facts and says pass, skip or problem. */
export interface Check {
  /** Never change an id: "since last time" compares results by it. */
  id: string;
  area: AreaId;
  severity: Severity;
  /** What a page that passes gets right. Shown in the "stands straight" list. */
  passes: string;
  why: string;
  run(facts: Facts): Outcome;
}

export const pass = (note?: string): Outcome => ({ state: "pass", note });
export const skip = (reason: string): Outcome => ({ state: "skip", reason });
export const problem = (details: Omit<Problem, "state">): Outcome => ({ state: "problem", ...details });

export const NOT_IN_SHELL = "This page is built by JavaScript in the browser, so we could not see this part.";

/** "1 image has", "3 images have" */
export const has = (amount: number) => (amount === 1 ? "has" : "have");
export const is = (amount: number) => (amount === 1 ? "is" : "are");

const MAX_EVIDENCE = 5;

/** Shows the tags themselves, with their line numbers. */
export function tagEvidence(page: HtmlPage, elements: El[], note?: (el: El) => string | undefined): Evidence[] {
  return elements.slice(0, MAX_EVIDENCE).map((el) => ({ text: page.source(el), code: true, line: el.line || undefined, note: note?.(el) }));
}

export function listEvidence<T>(items: T[], toEvidence: (item: T) => Evidence): Evidence[] {
  return items.slice(0, MAX_EVIDENCE).map(toEvidence);
}

/** A short, readable form of a file address. */
export function fileName(url: URL): string {
  const path = decodeSafely(url.pathname);
  return shorten(path.length > 60 ? `…${path.slice(-58)}` : path, 62);
}

export function decodeSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Escapes text that goes into an HTML snippet, so a visitor can paste it as it is. */
export function attribute(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/** Cuts a text at a word or sentence end. Used to suggest a description from the page's own words. */
export function firstWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = cut.lastIndexOf(". ");
  if (sentence > max * 0.5) return cut.slice(0, sentence + 1);
  return cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : max);
}
