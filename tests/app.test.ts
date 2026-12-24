import { describe, expect, it, vi } from "vitest";
import sample from "@/data/sample-report.json";
import { readWish, wishPath } from "@/lib/app/address-bar";
import { SurveyStore } from "@/lib/app/survey-store";
import type { requestSurvey } from "@/lib/survey/client";
import type { Report, SurveyEvent } from "@/lib/survey/types";

const report = sample as unknown as Report;

describe("the address bar", () => {
  it("writes short links that lead back to the same survey", () => {
    expect(wishPath({ url: "https://example.com/" })).toBe("/?url=example.com");
    const odd = "http://example.com/a b?x=1&y=ü#top";
    expect(readWish(wishPath({ url: odd }).slice(1)).url).toBe(odd);
    expect(wishPath({ isSample: true })).toBe("/?sample");
    expect(wishPath({})).toBe("/");
  });

  it("ignores what it does not know and cuts what is far too long", () => {
    expect(readWish("?utm_source=x")).toEqual({ url: "", isSample: false });
    expect(readWish(`?url=${"a".repeat(9000)}`).url).toHaveLength(2000);
  });
});

describe("a survey in the browser", () => {
  const events: SurveyEvent[] = [
    { type: "step", step: "address", state: "start" },
    { type: "step", step: "address", state: "done", detail: "192.0.2.1", ms: 12 },
    { type: "count", step: "links", done: 3, total: 9 },
    { type: "outline", outline: report.outline },
    { type: "report", report },
  ];

  it("follows the events of the server", () => {
    const store = new SurveyStore(async (_address, onEvent) => events.forEach(onEvent));
    const seen = vi.fn();
    store.subscribe(seen);
    store.start("marigoldbakery.example");
    const state = store.snapshot();
    expect(state.phase).toBe("done");
    expect(state.steps.find((step) => step.id === "address")).toMatchObject({ state: "done", ms: 12 });
    expect(state.steps.find((step) => step.id === "links")).toMatchObject({ done: 3, total: 9 });
    expect(state.isDrawn).toBe(false);
    expect(seen).toHaveBeenCalled();
  });

  it("stops the old survey when a new one starts", () => {
    const signals: AbortSignal[] = [];
    const request: typeof requestSurvey = async (_address, _onEvent, signal) => void signals.push(signal);
    const store = new SurveyStore(request);
    store.start("a.example");
    store.start("b.example");
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    expect(store.snapshot().address).toBe("b.example");
  });

  it("plays the sample back and ticks findings on and off", async () => {
    const store = new SurveyStore();
    await store.startSample(async () => report);
    expect(store.snapshot()).toMatchObject({ phase: "done", isSample: true });
    store.toggleFixed("title");
    expect(store.snapshot().fixed.has("title")).toBe(true);
    store.toggleFixed("title");
    expect(store.snapshot().fixed.size).toBe(0);
  });

  it("does not show a sample that was left before it arrived", async () => {
    const store = new SurveyStore();
    let arrive: (value: Report) => void = () => undefined;
    const waiting = store.startSample(() => new Promise((resolve) => (arrive = resolve)));
    store.stop();
    arrive(report);
    await waiting;
    expect(store.snapshot().phase).toBe("idle");
  });
});
