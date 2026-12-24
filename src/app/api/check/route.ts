import { isFromAnotherSite, readField } from "@/lib/server/guard";
import { ndjsonResponse } from "@/lib/server/ndjson";
import { createRateLimiter, visitorAddress } from "@/lib/server/rate-limit";
import { SafeFetchError } from "@/lib/server/safe-fetch";
import { fetchFailure, NOT_FROM_HERE, rateLimited } from "@/lib/survey/failures";
import { survey } from "@/lib/survey/run";
import type { Failure, SurveyEvent } from "@/lib/survey/types";

/** A survey stops itself after about 32 seconds. This is the last safety net of the hosting platform. */
export const maxDuration = 60;

const checkLimit = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 });

const refuse = (failure: Failure, status: number, headers?: HeadersInit) => Response.json({ type: "failed", failure } satisfies SurveyEvent, { status, headers });

/** Surveys one page. Nothing about the page or the visitor is stored. */
export async function POST(request: Request): Promise<Response> {
  if (isFromAnotherSite(request.headers)) return refuse(NOT_FROM_HERE, 403);
  const address = await readField(request, "url");
  if (!address) return refuse(fetchFailure(new SafeFetchError("invalid-url")), 400);

  const visit = checkLimit(visitorAddress(request.headers));
  if (!visit.allowed) return refuse(rateLimited(visit.retryAfterSeconds), 429, { "retry-after": String(visit.retryAfterSeconds) });

  return ndjsonResponse<SurveyEvent>((emit, signal) => survey(address, { emit, signal }), request.signal);
}
