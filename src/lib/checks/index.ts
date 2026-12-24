import type { AreaId } from "@/data/areas";
import type { Facts } from "@/lib/survey/facts";
import { POINTS } from "@/lib/survey/score";
import type { Finding, PassedCheck, SkippedCheck } from "@/lib/survey/types";
import { accessChecks } from "./access";
import { aiChecks } from "./ai";
import type { Check, Problem } from "./helpers";
import { linkChecks } from "./links";
import { phoneChecks } from "./phone";
import { safetyChecks } from "./safety";
import { searchPageChecks } from "./search-page";
import { searchSiteChecks } from "./search-site";
import { speedChecks } from "./speed";

/** To add a check, write it in the file of its area. It appears everywhere by itself. */
export const CHECKS: Check[] = [...searchPageChecks, ...searchSiteChecks, ...accessChecks, ...speedChecks, ...safetyChecks, ...phoneChecks, ...linkChecks, ...aiChecks];

export interface CheckResults {
  findings: Finding[];
  passed: PassedCheck[];
  skipped: SkippedCheck[];
}

/** Turns an element into its block on the drawing. */
export type Pinner = (problem: Problem, area: AreaId) => Finding["pin"];

function toFinding(check: Check, found: Problem, pinner?: Pinner): Finding {
  const amount = found.count ?? found.evidence.length;
  return {
    id: check.id,
    area: check.area,
    severity: found.severity ?? check.severity,
    title: found.title,
    evidence: found.evidence,
    more: Math.max(0, amount - found.evidence.length),
    why: check.why,
    fix: found.fix,
    snippet: found.snippet,
    doubt: found.doubt,
    pin: pinner?.(found, check.area) ?? found.pin,
  };
}

/** Takes well under a second. Only a page that was built to be slow comes near this limit. */
const LONGEST_MS = 8000;

export function runChecks(facts: Facts, pinner?: Pinner, checks: Check[] = CHECKS): CheckResults {
  const results: CheckResults = { findings: [], passed: [], skipped: [] };
  const began = performance.now();
  for (const check of checks) {
    const about = { id: check.id, area: check.area, text: check.passes };
    if (performance.now() - began > LONGEST_MS) {
      results.skipped.push({ ...about, reason: "This page is so large that we ran out of time." });
      continue;
    }
    try {
      const outcome = check.run(facts);
      if (outcome.state === "problem") results.findings.push(toFinding(check, outcome, pinner));
      else if (outcome.state === "pass") results.passed.push({ ...about, text: outcome.note ? `${check.passes}: ${outcome.note}` : check.passes });
      else results.skipped.push({ ...about, reason: outcome.reason });
    } catch {
      // One faulty check must not cost the visitor the other ninety.
      results.skipped.push({ ...about, reason: "This check failed on our side. Please report it." });
    }
  }
  results.findings.sort((a, b) => POINTS[b.severity] - POINTS[a.severity]);
  return results;
}
