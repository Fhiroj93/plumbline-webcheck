import type { Device, SpeedAnswer, SpeedResult } from "@/lib/speed/types";

const ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";

interface Audit {
  title?: string;
  displayValue?: string;
  numericValue?: number;
  score?: number | null;
  scoreDisplayMode?: string;
  metricSavings?: Record<string, number>;
}

interface Answer {
  error?: { code?: number; message?: string; errors?: { reason?: string }[] };
  lighthouseResult?: { audits?: Record<string, Audit>; categories?: { performance?: { score?: number | null } }; runtimeError?: { code?: string } };
  loadingExperience?: { origin_fallback?: boolean; metrics?: Record<string, { percentile?: number }> };
}

const unavailable = (title: string, message: string): SpeedAnswer => ({ state: "unavailable", title, message });
const round = (value: number | undefined, digits = 0) => (typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(digits)) : null);

export const NO_KEY = unavailable("Google's test is not set up here", "This copy of Plumbline has no key for Google PageSpeed Insights. The rest of the survey does not need it.");
export const TOO_SLOW = unavailable("Google took too long", "The test did not finish in time. That happens with slow or very large pages.");
const NO_RUNS_LEFT = unavailable("Google has no test runs left for us", "The daily number of free tests is used up. It starts again tomorrow.");
const KEY_REFUSED = unavailable("Google refused our key", "This is a problem on our side. The rest of the survey does not need it.");
const COULD_NOT_OPEN = unavailable("Google's browser could not open the page", "The site did not answer it, or showed it something else than a web page.");
const BROKE = unavailable("Google's test did not work", "It ended with an error on Google's side. Trying again often helps.");

/** Turns Google's errors into our own words. Its original text can repeat the request, so it is never passed on. */
export function explainError(status: number, answer: Answer): SpeedAnswer {
  const reason = answer.error?.errors?.[0]?.reason ?? "";
  const message = answer.error?.message ?? "";
  if (status === 429 || /quota|rateLimit|dailyLimit/i.test(reason)) return NO_RUNS_LEFT;
  if (/api key|API_KEY|has not been used|disabled/i.test(message) || status === 401 || status === 403) return KEY_REFUSED;
  if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS_FAILURE|NOT_HTML|INSECURE_DOCUMENT|unable to (process|resolve)/i.test(message)) return COULD_NOT_OPEN;
  return BROKE;
}

function ideasFrom(audits: Record<string, Audit>): SpeedResult["ideas"] {
  const saving = (audit: Audit) => Math.max(audit.metricSavings?.LCP ?? 0, audit.metricSavings?.TBT ?? 0);
  return Object.values(audits)
    .filter((audit) => audit.title && typeof audit.score === "number" && audit.score < 0.9 && saving(audit) >= 100)
    .sort((a, b) => saving(b) - saving(a))
    .slice(0, 4)
    .map((audit) => ({ title: (audit.title ?? "").slice(0, 120), saves: `${(saving(audit) / 1000).toFixed(1)} s` }));
}

export function readAnswer(answer: Answer, device: Device): SpeedAnswer {
  const run = answer.lighthouseResult;
  if (!run?.audits || run.runtimeError?.code) return run?.runtimeError?.code === "NO_ERROR" ? BROKE : COULD_NOT_OPEN;
  const { audits } = run;
  const score = run.categories?.performance?.score;
  const metrics = answer.loadingExperience?.origin_fallback ? undefined : answer.loadingExperience?.metrics;
  const field = metrics && {
    lcp: round(metrics.LARGEST_CONTENTFUL_PAINT_MS?.percentile),
    inp: round(metrics.INTERACTION_TO_NEXT_PAINT?.percentile),
    // Google sends this one multiplied by 100.
    cls: metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile === undefined ? null : round(metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100, 2),
  };
  return {
    state: "ready",
    result: {
      device,
      score: typeof score === "number" ? Math.round(score * 100) : null,
      lcp: round(audits["largest-contentful-paint"]?.numericValue),
      tbt: round(audits["total-blocking-time"]?.numericValue),
      cls: round(audits["cumulative-layout-shift"]?.numericValue, 3),
      field: field && Object.values(field).some((value) => value !== null) ? field : null,
      ideas: ideasFrom(audits),
    },
  };
}

export async function runPageSpeed(url: URL, device: Device, key: string, signal: AbortSignal, request: typeof fetch = fetch): Promise<SpeedAnswer> {
  const query = new URLSearchParams({ url: url.href, strategy: device, category: "performance", locale: "en" });
  try {
    // The key travels in a header, so it can never end up in an address that something writes to a log.
    const response = await request(`${ENDPOINT}?${query}`, { headers: { "x-goog-api-key": key }, signal, cache: "no-store" });
    const answer = (await response.json()) as Answer;
    return response.ok ? readAnswer(answer, device) : explainError(response.status, answer);
  } catch {
    return signal.aborted ? TOO_SLOW : BROKE;
  }
}
