export type Device = "mobile" | "desktop";

/** One run of Google's test in a real browser. Null means that Google did not measure it. */
export interface SpeedResult {
  device: Device;
  /** Google's own score from 0 to 100. */
  score: number | null;
  /** Largest Contentful Paint in milliseconds: when the main thing on the screen is there. */
  lcp: number | null;
  /** Total Blocking Time in milliseconds: how long the page does not react while it loads. */
  tbt: number | null;
  /** Cumulative Layout Shift: how much things jump. Has no unit. */
  cls: number | null;
  /** What real Chrome users got in the last 28 days, when enough of them visited. */
  field: { lcp: number | null; inp: number | null; cls: number | null } | null;
  /** The biggest things to improve, in Google's words. */
  ideas: { title: string; saves: string }[];
}

export type SpeedAnswer = { state: "ready"; result: SpeedResult } | { state: "unavailable"; title: string; message: string };
