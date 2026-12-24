import type { Device, SpeedAnswer } from "./types";

export interface SpeedState {
  /** The page that is tested. Empty when no test was asked for. */
  url: string;
  isSample: boolean;
  /** When the test began, to show how long it has been running. */
  began: number;
  mobile: SpeedAnswer | null;
  desktop: SpeedAnswer | null;
}

const NONE: SpeedState = { url: "", isSample: false, began: 0, mobile: null, desktop: null };
const LOST: SpeedAnswer = { state: "unavailable", title: "The connection broke", message: "We lost the connection while Google was testing. Everything else on this page is not affected." };

export const isWaiting = ({ url, mobile, desktop }: SpeedState) => url !== "" && !(mobile && desktop);

/** Google's test in a real browser. It takes much longer than the survey, so it runs on its own. */
export class SpeedStore {
  private state = NONE;
  private running: AbortController | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly request: typeof fetch = (...args) => fetch(...args)) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly snapshot = () => this.state;

  private set(change: Partial<SpeedState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  /** Both devices are tested at the same time. Each result is shown as soon as it is there. */
  readonly start = (url: string) => {
    this.running?.abort();
    const { signal } = (this.running = new AbortController());
    this.set({ ...NONE, url, began: Date.now() });
    for (const device of ["mobile", "desktop"] as const) void this.ask(url, device, signal);
  };

  showSample(mobile: SpeedAnswer, desktop: SpeedAnswer) {
    this.running?.abort();
    this.set({ ...NONE, url: "sample", isSample: true, mobile, desktop });
  }

  stop() {
    this.running?.abort();
    if (this.state.url) this.set(NONE);
  }

  private async ask(url: string, device: Device, signal: AbortSignal) {
    let answer: SpeedAnswer = LOST;
    try {
      const response = await this.request(`/api/speed?${new URLSearchParams({ url, device })}`, { signal });
      const body: unknown = await response.json();
      if (isAnswer(body)) answer = body;
    } catch {
      // Shown as a lost connection below, unless the visitor has left this survey.
    }
    if (!signal.aborted) this.set({ [device]: answer });
  }
}

function isAnswer(body: unknown): body is SpeedAnswer {
  return typeof body === "object" && body !== null && "state" in body && (body.state === "ready" || body.state === "unavailable");
}
