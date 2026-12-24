import { snapLine } from "@/lib/motion/plumb";
import { prefersCalm } from "@/lib/motion/spring";
import { SpeedStore } from "@/lib/speed/speed-store";
import type { Report } from "@/lib/survey/types";
import { readWish, wishPath } from "./address-bar";
import { SurveyStore } from "./survey-store";

/**
 * first     the first screen with the sentence to type in
 * cutting   the first screen is cut along the string, and its halves slide away
 * survey    the drawing and the report
 */
export type Screen = "first" | "cutting" | "survey";

const loadSample = async () => (await import("@/data/sample-report.json")).default as unknown as Report;

/** Knows which screen is shown and which survey runs. Lives outside React, so that the back button can drive it as well. */
class AppStore {
  readonly survey = new SurveyStore();
  /** Google's test of the same page. It starts when the survey is finished. */
  readonly speed = new SpeedStore();
  private tested = 0;
  private current: Screen = "first";
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.survey.subscribe(() => void this.followSurvey());
  }

  private async followSurvey() {
    const { run, phase, report, isSample } = this.survey.snapshot();
    if (phase === "running" || phase === "idle") return this.speed.stop();
    if (phase !== "done" || !report || this.tested === run) return;
    this.tested = run;
    if (!isSample) return this.speed.start(report.page.url);
    const { SAMPLE_SPEED } = await import("@/data/sample-speed");
    if (this.survey.snapshot().run === run) this.speed.showSample(SAMPLE_SPEED.mobile, SAMPLE_SPEED.desktop);
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly screen = () => this.current;

  private show(screen: Screen) {
    this.current = screen;
    this.listeners.forEach((listener) => listener());
  }

  /** Runs what the address bar asks for, now and when the visitor goes back or forward. Returns a way to stop. */
  readonly connect = () => {
    const follow = () => {
      const wish = readWish(location.search);
      const { address, isSample } = this.survey.snapshot();
      if (wish.isSample) void (isSample || this.begin(() => this.survey.startSample(loadSample)));
      else if (!wish.url) this.goHome();
      else if (wish.url !== address || isSample) void this.begin(() => this.survey.start(wish.url));
    };
    follow();
    addEventListener("popstate", follow);
    return () => removeEventListener("popstate", follow);
  };

  readonly check = (address: string) => {
    history.pushState(null, "", wishPath({ url: address }));
    void this.begin(() => this.survey.start(address));
  };

  readonly sample = () => {
    history.pushState(null, "", wishPath({ isSample: true }));
    void this.begin(() => this.survey.startSample(loadSample));
  };

  /** Back to the first screen, ready for the next address. */
  readonly startOver = () => {
    history.pushState(null, "", "/");
    this.goHome();
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  /** Called when the two halves of the first screen are out of sight. */
  readonly cutDone = () => {
    if (this.current === "cutting") this.show("survey");
  };

  private goHome() {
    this.survey.stop();
    if (this.current !== "first") this.show("first");
  }

  private async begin(run: () => unknown) {
    const isFirst = this.current === "first";
    // The survey starts at once. The string needs a moment to be pulled and let go.
    void run();
    if (isFirst) await snapLine();
    window.scrollTo({ top: 0, behavior: "instant" });
    if (isFirst && this.survey.snapshot().phase !== "idle") this.show(prefersCalm() ? "survey" : "cutting");
  }
}

export const app = new AppStore();
