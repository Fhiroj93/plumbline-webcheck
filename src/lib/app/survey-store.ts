import { requestSurvey } from "@/lib/survey/client";
import type { Failure, Outline, PageSummary, Report, StepId, SurveyEvent } from "@/lib/survey/types";

export interface StepState {
  id: StepId;
  state: "waiting" | "running" | "done";
  detail?: string;
  ms?: number;
  /** For files and links: how many of them are finished. */
  done?: number;
  total?: number;
}

export interface SurveyState {
  /** Counts up with every survey, so that the page can start a fresh drawing. */
  run: number;
  phase: "idle" | "running" | "done" | "failed";
  address: string;
  isSample: boolean;
  steps: StepState[];
  page: PageSummary | null;
  outline: Outline | null;
  report: Report | null;
  failure: Failure | null;
  /** True when the drawing is finished and may lean. The server is often faster than the pen. */
  isDrawn: boolean;
  /** Findings the visitor has ticked off. */
  fixed: ReadonlySet<string>;
}

const STEPS: StepId[] = ["address", "page", "headers", "structure", "site", "files", "links", "checks"];

const IDLE: SurveyState = {
  run: 0,
  phase: "idle",
  address: "",
  isSample: false,
  steps: STEPS.map((id) => ({ id, state: "waiting" })),
  page: null,
  outline: null,
  report: null,
  failure: null,
  isDrawn: false,
  fixed: new Set(),
};

type SurveyRequest = typeof requestSurvey;

/** One survey from the address to the report. */
export class SurveyStore {
  private state = IDLE;
  private readonly listeners = new Set<() => void>();
  private running: AbortController | null = null;

  constructor(private readonly request: SurveyRequest = requestSurvey) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly snapshot = () => this.state;

  private set(change: Partial<SurveyState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  start(address: string) {
    this.running?.abort();
    const mine = (this.running = new AbortController());
    this.set({ ...IDLE, run: this.state.run + 1, phase: "running", address });
    void this.request(address, (event) => this.receive(event), mine.signal);
  }

  /** The sample is a survey that was made before. Its steps are played back, so that it is drawn like any other. */
  async startSample(load: () => Promise<Report>) {
    this.running?.abort();
    const { signal } = (this.running = new AbortController());
    this.set({ ...IDLE, run: this.state.run + 1, phase: "running", address: "marigoldbakery.example", isSample: true });
    const report = await load();
    if (signal.aborted) return;
    const { page, outline } = report;
    const events: SurveyEvent[] = [
      { type: "step", step: "address", state: "done", detail: "A made-up bakery", ms: 0 },
      { type: "step", step: "page", state: "done", detail: `Answered with ${page.status}`, ms: page.waitMs },
      { type: "page", page },
      { type: "step", step: "headers", state: "done", detail: `${page.headerCount} headers`, ms: 1 },
      { type: "outline", outline },
      { type: "step", step: "structure", state: "done", detail: `${outline.elements} elements`, ms: 6 },
      { type: "step", step: "site", state: "done", detail: "robots.txt and sitemap", ms: 180 },
      { type: "step", step: "files", state: "done", detail: `${report.files.length} files`, ms: 420 },
      { type: "step", step: "links", state: "done", detail: `${report.links.length} links`, ms: 760 },
      { type: "step", step: "checks", state: "done", detail: `${report.findings.length + report.passed.length} checks`, ms: 9 },
      { type: "report", report },
    ];
    for (const event of events) this.receive(event);
  }

  stop() {
    this.running?.abort();
    this.running = null;
    if (this.state.phase !== "idle") this.set({ ...IDLE, run: this.state.run });
  }

  /** Called when the pen has drawn everything there is. */
  readonly drawn = () => {
    if (!this.state.isDrawn) this.set({ isDrawn: true });
  };

  readonly toggleFixed = (id: string) => {
    const fixed = new Set(this.state.fixed);
    if (!fixed.delete(id)) fixed.add(id);
    this.set({ fixed });
  };

  private receive(event: SurveyEvent) {
    switch (event.type) {
      case "step":
        return this.step(event.step, { state: event.state === "done" ? "done" : "running", detail: event.detail, ms: event.ms });
      case "count":
        return this.step(event.step, { state: "running", done: event.done, total: event.total });
      case "page":
        return this.set({ page: event.page });
      case "outline":
        return this.set({ outline: event.outline });
      case "report":
        return this.set({ phase: "done", report: event.report, page: event.report.page, outline: event.report.outline });
      case "failed":
        return this.set({ phase: "failed", failure: event.failure });
    }
  }

  private step(id: StepId, change: Partial<StepState>) {
    this.set({ steps: this.state.steps.map((step) => (step.id === id ? { ...step, ...change } : step)) });
  }
}
