"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bench } from "@/components/survey/Bench";
import { ActiveFinding } from "@/lib/app/active-finding";
import type { SurveyState, SurveyStore } from "@/lib/app/survey-store";
import { describeDrawing, layoutDrawing } from "@/lib/drawing/layout";
import { placeMarkers } from "@/lib/drawing/markers";
import { roomFor, unitFor } from "@/lib/drawing/room";
import { Drafter } from "@/lib/motion/drafter";
import { LeanView } from "@/lib/motion/lean-view";
import { refreshLine } from "@/lib/motion/plumb";
import { prefersCalm } from "@/lib/motion/spring";
import { byEffect, judge } from "@/lib/survey/score";
import { subscribeToSize, windowSize } from "@/lib/window-size";
import { FailureNote } from "./FailureNote";
import { Findings } from "./Findings";
import type { Filter } from "./Posts";
import { SiteLog } from "./SiteLog";

interface StageProps {
  state: SurveyState;
  store: SurveyStore;
  onStop: () => void;
}

/** The survey: the page is drawn while the server works, then leans against the string. The findings stand beside it. */
export function Stage({ state, store, onStop }: StageProps) {
  const { report, outline, page, fixed, isDrawn, phase } = state;
  const size = useSyncExternalStore(subscribeToSize, windowSize);
  const room = roomFor(size);
  const root = useRef<HTMLDivElement>(null);
  const pen = useRef<Drafter>(null);
  const tilt = useRef<LeanView>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [active] = useState(() => new ActiveFinding());

  const drawing = useMemo(() => {
    if (!outline) return null;
    const { tall, width: across } = roomFor(size);
    return layoutDrawing({ outline, page: page ?? undefined, files: report?.files }, { tall, across });
  }, [outline, page, report, size]);
  const findings = useMemo(() => (report ? [...report.findings].sort(byEffect(judge(report.findings, report.passed).areas)) : []), [report]);
  const unit = drawing ? unitFor(room, drawing) : 1;
  const markers = useMemo(() => (drawing && isDrawn ? placeMarkers(drawing, findings, unit) : []), [drawing, isDrawn, findings, unit]);
  const score = useMemo(() => {
    if (!report) return null;
    const left = report.findings.filter((finding) => !fixed.has(finding.id));
    return judge(left, [...report.passed, ...report.findings.filter((finding) => fixed.has(finding.id))]);
  }, [report, fixed]);
  const lean = isDrawn && score ? score.lean : 0;

  useEffect(() => {
    if (!root.current) return;
    pen.current = new Drafter(root.current, store.drawn);
    tilt.current = new LeanView(root.current);
    pen.current.wait();
    return () => {
      pen.current?.destroy();
      tilt.current?.destroy();
    };
  }, [store]);

  useEffect(() => {
    if (drawing) pen.current?.draw(drawing, phase === "done");
  }, [drawing, phase]);

  // The markers are part of what leans, so this runs again when they appear.
  useEffect(() => tilt.current?.to(lean), [lean, markers, drawing]);
  useEffect(() => refreshLine(), [isDrawn, phase, room.isWide]);

  const pick = (id: string) => {
    setFilter("all");
    setOpen(id);
    active.show(id);
    requestAnimationFrame(() => {
      const row = document.getElementById(`finding-${id}`);
      row?.scrollIntoView({ block: room.isWide ? "center" : "start", behavior: prefersCalm() ? "instant" : "smooth" });
      row?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    });
  };

  return (
    <section className="stage" data-band="" data-wide={room.isWide || undefined} data-failed={Boolean(state.failure) || undefined} aria-label="Survey" aria-busy={phase === "running" || !isDrawn}>
      {!state.failure && <h1 className="sr-only">Survey of {outline?.address ?? state.address}</h1>}
      <div ref={root} className="stage-sheet" data-drafting={(phase !== "failed" && !isDrawn) || undefined}>
        <Bench state={state} room={room} drawing={drawing} markers={markers} active={active} score={score} findings={findings} label={outline ? describeDrawing({ outline, page: page ?? undefined }) : undefined} filter={filter} onFilter={setFilter} onPick={pick} onStop={onStop} />
      </div>
      <div className="stage-side" data-field="b" data-band={room.isWide ? undefined : ""} style={room.isWide ? { marginLeft: room.right, paddingRight: room.margin } : undefined}>
        {!room.isWide && !state.failure && <span className="hang" data-hang="" />}
        {state.failure ? (
          <FailureNote failure={state.failure} address={state.address} />
        ) : report && isDrawn && score ? (
          <Findings report={report} findings={findings} areas={score.areas} filter={filter} onFilter={setFilter} open={open} onOpen={setOpen} active={active} fixed={fixed} onFixed={store.toggleFixed} hasPosts={!room.isWide} />
        ) : (
          <SiteLog steps={state.steps} />
        )}
      </div>
    </section>
  );
}
