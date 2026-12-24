import { AREAS, type AreaId } from "@/data/areas";
import type { AreaScore, Finding, PassedCheck, Severity } from "./types";

/** Points an area loses for each finding. A note costs nothing: it is information, not a fault. */
export const POINTS: Record<Severity, number> = { high: 25, medium: 12, low: 4, note: 0 };

/** Degrees of lean for every point missing from 100. A score of 0 leans 12 degrees. */
export const DEGREES_PER_POINT = 0.12;

export const leanOf = (score: number) => (100 - score) * DEGREES_PER_POINT;

export function scoreAreas(findings: Pick<Finding, "area" | "severity">[], passed: Pick<PassedCheck, "area">[]): AreaScore[] {
  return AREAS.map(({ id }) => {
    const mine = findings.filter((finding) => finding.area === id);
    const checked = mine.length > 0 || passed.some((check) => check.area === id);
    const lost = mine.reduce((sum, finding) => sum + POINTS[finding.severity], 0);
    return { id, lost, score: checked ? Math.max(0, 100 - lost) : null };
  });
}

/** The weighted average. Areas that could not be checked are left out, and the other weights fill the gap. */
export function overallScore(areas: AreaScore[]): number {
  const counted = AREAS.flatMap((area) => {
    const score = areas.find((item) => item.id === area.id)?.score;
    return score === null || score === undefined ? [] : [{ weight: area.weight, score }];
  });
  const weight = counted.reduce((sum, item) => sum + item.weight, 0);
  return weight ? counted.reduce((sum, item) => sum + item.score * item.weight, 0) / weight : 0;
}

export interface Verdict {
  areas: AreaScore[];
  overall: number;
  lean: number;
}

export function judge(findings: Pick<Finding, "area" | "severity">[], passed: Pick<PassedCheck, "area">[]): Verdict {
  const areas = scoreAreas(findings, passed);
  const overall = overallScore(areas);
  return { areas, overall, lean: leanOf(overall) };
}

/** How many degrees one finding adds to the lean when nothing else changes. */
export function leanFrom(finding: Pick<Finding, "area" | "severity">, areas: AreaScore[]): number {
  const checked = new Set<AreaId>(areas.filter((area) => area.score !== null).map((area) => area.id));
  const total = AREAS.reduce((sum, area) => sum + (checked.has(area.id) ? area.weight : 0), 0);
  const weight = AREAS.find((area) => area.id === finding.area)?.weight ?? 0;
  return total ? (POINTS[finding.severity] * weight * DEGREES_PER_POINT) / total : 0;
}

/** Biggest effect first. Findings with the same effect keep the order of the areas. */
export function byEffect(areas: AreaScore[]) {
  const order = (finding: Finding) => AREAS.findIndex((area) => area.id === finding.area);
  return (a: Finding, b: Finding) => leanFrom(b, areas) - leanFrom(a, areas) || order(a) - order(b);
}

/** One plain sentence for the lean. */
export function verdictWords(lean: number): string {
  if (lean < 0.4) return "Straight. This page is in very good shape.";
  if (lean < 1.5) return "Nearly straight. A few small things are left.";
  if (lean < 3) return "A small lean. Worth an afternoon of work.";
  if (lean < 5) return "A clear lean. Start with the first three findings.";
  if (lean < 8) return "A strong lean. The first few fixes will help the most.";
  return "Hard to miss. The good news: the first fixes will change a lot.";
}
