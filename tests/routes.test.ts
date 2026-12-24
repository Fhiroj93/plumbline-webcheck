import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/speed/route";
import { POST } from "@/app/api/check/route";
import { safeFetch } from "@/lib/server/safe-fetch";
import { requestSurvey } from "@/lib/survey/client";
import type { SurveyEvent } from "@/lib/survey/types";
import { marigoldWeb } from "./helpers/marigold";

vi.mock("@/lib/server/safe-fetch", async (original) => ({ ...(await original<object>()), safeFetch: vi.fn() }));
vi.mock("@/lib/server/tls-probe", () => ({ probeTls: async () => null }));

let visitor = 0;
const check = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/check", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "x-real-ip": `visitor-${visitor}`, ...headers } }));
const eventsOf = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as SurveyEvent);

beforeEach(() => {
  visitor++;
  vi.mocked(safeFetch).mockImplementation(marigoldWeb() as typeof safeFetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/check", () => {
  it("streams one event per line and ends with the report", async () => {
    const response = await check({ url: "marigoldbakery.example" });
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect(response.headers.get("cache-control")).toContain("no-transform");
    const events = await eventsOf(response);
    expect(events[0]).toEqual({ type: "step", step: "address", state: "start" });
    expect(events.at(-1)?.type).toBe("report");
  });

  it.each([["not json", "{"], ["no address", {}], ["a list", { url: ["a.example"] }], ["an empty address", { url: "  " }], ["a novel", { url: `https://a.example/${"x".repeat(9000)}` }]])("answers %s with an explanation", async (_, body) => {
    const response = await check(body);
    expect(response.status).toBe(400);
    expect((await eventsOf(response))[0]).toMatchObject({ type: "failed", failure: { code: "invalid-url" } });
    expect(safeFetch).not.toHaveBeenCalledWith(expect.stringContaining("a.example"), expect.anything());
  });

  it("does not work for other websites", async () => {
    expect((await check({ url: "marigoldbakery.example" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await check({ url: "marigoldbakery.example" }, { "sec-fetch-site": "same-origin" })).status).toBe(200);
  });

  it("slows down one busy visitor without stopping the others", async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await check({ url: "marigoldbakery.example" })).status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(20);
    expect(statuses.at(-1)).toBe(429);
    visitor += 1000;
    expect((await check({ url: "marigoldbakery.example" })).status).toBe(200);
  });
});

describe("reading the stream in the browser", () => {
  const bytes = (...parts: string[]) => new ReadableStream<Uint8Array>({ start(controller) { parts.forEach((part) => controller.enqueue(new TextEncoder().encode(part))); controller.close(); } });
  const listen = async (body: ReadableStream<Uint8Array> | null, signal = new AbortController().signal) => {
    const events: SurveyEvent[] = [];
    await requestSurvey("a.example", (event) => events.push(event), signal, async () => new Response(body));
    return events;
  };

  it("puts lines together that arrive in pieces, also inside a letter", async () => {
    const line = `${JSON.stringify({ type: "failed", failure: { code: "empty", title: "रोटी", message: "", next: [] } })}\n`;
    const raw = new TextEncoder().encode(line);
    const cut = new ReadableStream<Uint8Array>({ start(controller) { for (const byte of raw) controller.enqueue(new Uint8Array([byte])); controller.close(); } });
    expect(await listen(cut)).toMatchObject([{ failure: { title: "रोटी" } }]);
  });

  it("says so when the connection breaks in the middle", async () => {
    expect((await listen(bytes('{"type":"step","step":"address","state":"start"}\n{"type":"st'))).at(-1)).toMatchObject({ type: "failed", failure: { code: "offline" } });
    expect((await listen(null)).at(-1)).toMatchObject({ failure: { code: "offline" } });
  });

  it("stays quiet after the visitor stopped it", async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await listen(bytes('{"type":"step","step":"address","state":"start"}\n'), stop.signal)).toEqual([]);
  });
});

describe("GET /api/speed", () => {
  const KEY = "test-key-that-must-stay-secret";
  const speed = (query: string, headers = {}) => GET(new NextRequest(`http://localhost/api/speed?${query}`, { headers: { "x-real-ip": `visitor-${visitor}`, ...headers } }));
  const google = (status: number, body: unknown) => {
    const request = vi.fn(async (...sent: Parameters<typeof fetch>) => (sent.length ? Response.json(body, { status }) : Response.error()));
    vi.stubGlobal("fetch", request);
    return request;
  };
  const run = {
    lighthouseResult: {
      categories: { performance: { score: 0.62 } },
      audits: {
        "largest-contentful-paint": { numericValue: 3480.4 }, "total-blocking-time": { numericValue: 210 }, "cumulative-layout-shift": { numericValue: 0.0312 },
        "image-delivery-insight": { title: "Improve image delivery", score: 0, metricSavings: { LCP: 1250 } }, "small-thing": { title: "Small", score: 0, metricSavings: { LCP: 20 } },
      },
    },
    loadingExperience: { metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2900 }, INTERACTION_TO_NEXT_PAINT: { percentile: 180 }, CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 } } },
  };

  it("works without a key: it says that the test is not set up", async () => {
    vi.stubEnv("PAGESPEED_API_KEY", "");
    const request = google(200, run);
    expect(await (await speed("url=shop.example")).json()).toMatchObject({ state: "unavailable", title: expect.stringContaining("not set up") });
    expect(request).not.toHaveBeenCalled();
  });

  it("turns Google's answer into the few numbers we show", async () => {
    vi.stubEnv("PAGESPEED_API_KEY", KEY);
    const request = google(200, run);
    expect(await (await speed("url=shop.example&device=desktop")).json()).toEqual({
      state: "ready",
      result: { device: "desktop", score: 62, lcp: 3480, tbt: 210, cls: 0.031, field: { lcp: 2900, inp: 180, cls: 0.05 }, ideas: [{ title: "Improve image delivery", saves: "1.3 s" }] },
    });
    expect(String(request.mock.calls[0][0])).not.toContain(KEY);
  });

  it.each([
    [429, { error: { code: 429, message: `Quota exceeded for key ${KEY}` } }, "no test runs left"],
    [400, { error: { code: 400, message: `API key not valid: ${KEY}` } }, "refused our key"],
    [500, { error: { code: 500, message: "Lighthouse returned error: ERRORED_DOCUMENT_REQUEST" } }, "could not open the page"],
    [500, { error: { code: 500, message: `Internal error ${KEY}` } }, "did not work"],
    [200, { lighthouseResult: { runtimeError: { code: "NO_FCP" }, audits: {} } }, "could not open the page"],
  ])("explains error %i without passing on Google's text", async (status, body, words) => {
    vi.stubEnv("PAGESPEED_API_KEY", KEY);
    google(status, body);
    const text = await (await speed("url=shop.example")).text();
    expect(text).toContain(words);
    expect(text).not.toContain(KEY);
  });

  it("never logs the key, even when the network fails", async () => {
    vi.stubEnv("PAGESPEED_API_KEY", KEY);
    const written = [vi.spyOn(console, "error"), vi.spyOn(console, "log"), vi.spyOn(console, "warn")];
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error(`failed with ${KEY}`); }));
    expect(await (await speed("url=shop.example")).text()).not.toContain(KEY);
    for (const spy of written) expect(JSON.stringify(spy.mock.calls)).not.toContain(KEY);
  });

  it("refuses private addresses and other websites", async () => {
    vi.stubEnv("PAGESPEED_API_KEY", KEY);
    const request = google(200, run);
    expect((await speed("url=http://localhost")).status).toBe(400);
    expect((await speed("")).status).toBe(400);
    expect((await speed("url=shop.example", { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(request).not.toHaveBeenCalled();
  });
});
