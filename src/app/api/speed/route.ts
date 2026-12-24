import type { NextRequest } from "next/server";
import { isFromAnotherSite } from "@/lib/server/guard";
import { NO_KEY, runPageSpeed } from "@/lib/server/pagespeed";
import { createRateLimiter, visitorAddress } from "@/lib/server/rate-limit";
import { parsePublicUrl } from "@/lib/server/safe-fetch";
import type { SpeedAnswer } from "@/lib/speed/types";

/** Google needs 10 to 40 seconds for one test. */
export const maxDuration = 60;
const GIVE_UP_MS = 54_000;

const speedLimit = createRateLimiter({ limit: 24, windowMs: 10 * 60_000 });

const answer = (body: SpeedAnswer, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Asks Google PageSpeed Insights to open a page in a real browser. The key stays on this server. */
export async function GET(request: NextRequest): Promise<Response> {
  if (isFromAnotherSite(request.headers)) return answer({ state: "unavailable", title: "Not from here", message: "This address only works for Plumbline itself." }, 403);
  const { searchParams } = request.nextUrl;
  const device = searchParams.get("device") === "desktop" ? "desktop" : "mobile";
  let url: URL;
  try {
    url = parsePublicUrl((searchParams.get("url") ?? "").slice(0, 2048));
  } catch {
    return answer({ state: "unavailable", title: "That is not a public web address", message: "Google can only test pages that everyone can open." }, 400);
  }

  const key = process.env.PAGESPEED_API_KEY;
  if (!key) return answer(NO_KEY);
  const visit = speedLimit(visitorAddress(request.headers));
  if (!visit.allowed) return answer({ state: "unavailable", title: "That was a lot of tests", message: `You can run Google's test again in ${Math.ceil(visit.retryAfterSeconds / 60)} minutes.` });

  return answer(await runPageSpeed(url, device, key, AbortSignal.any([request.signal, AbortSignal.timeout(GIVE_UP_MS)])));
}
