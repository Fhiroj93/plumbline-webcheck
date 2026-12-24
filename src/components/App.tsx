"use client";

import { lazy, Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { app } from "@/lib/app/app-store";
import { Hero } from "./hero/Hero";
import { Stage } from "./survey/Stage";

const ReportSections = lazy(() => import("./report/ReportSections"));

const first = () => "first" as const;

/** Shows the first screen or the survey. "children" are the sections that explain the tool; they stay below the first screen. */
export function App({ children }: { children?: ReactNode }) {
  const screen = useSyncExternalStore(app.subscribe, app.screen, first);
  const state = useSyncExternalStore(app.survey.subscribe, app.survey.snapshot, app.survey.snapshot);

  useEffect(() => app.connect(), []);

  return (
    <>
      {screen !== "first" && <Stage key={state.run} state={state} store={app.survey} onStop={app.startOver} />}
      {screen !== "first" && state.report && state.isDrawn && (
        <Suspense>
          <ReportSections key={state.run} state={state} report={state.report} />
        </Suspense>
      )}
      {screen !== "survey" && <Hero isLeaving={screen === "cutting"} onLeft={app.cutDone} onStart={app.check} onSample={app.sample} />}
      {screen === "first" && children}
    </>
  );
}
