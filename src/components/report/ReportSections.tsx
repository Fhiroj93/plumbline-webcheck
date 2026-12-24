"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { app } from "@/lib/app/app-store";
import type { SurveyState } from "@/lib/app/survey-store";
import { refreshLine } from "@/lib/motion/plumb";
import { byEffect, judge } from "@/lib/survey/score";
import type { Report } from "@/lib/survey/types";
import { LinksSection } from "./LinksSection";
import { MathsSection } from "./MathsSection";
import { RestSection } from "./RestSection";
import { SpeedSection } from "./SpeedSection";
import { TakeAway } from "./TakeAway";
import { TemplateSection } from "./TemplateSection";

/** Everything below the drawing. Loaded when the first survey starts, so that the first screen stays light. */
export default function ReportSections({ state, report }: { state: SurveyState; report: Report }) {
  const speed = useSyncExternalStore(app.speed.subscribe, app.speed.snapshot, app.speed.snapshot);
  const verdict = useMemo(() => judge(report.findings, report.passed), [report]);
  const findings = useMemo(() => [...report.findings].sort(byEffect(verdict.areas)), [report, verdict]);
  const open = findings.filter((finding) => finding.severity !== "note" && !state.fixed.has(finding.id));
  useEffect(() => refreshLine(), []);

  return (
    <>
      <SpeedSection state={speed} />
      <TemplateSection look={report.template} />
      <LinksSection report={report} />
      <MathsSection scores={verdict.areas} isMine={!state.isSample} />
      <RestSection report={report} />
      <TakeAway report={report} findings={findings} open={open} />
    </>
  );
}
