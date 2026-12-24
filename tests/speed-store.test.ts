import { describe, expect, it } from "vitest";
import { GOOD_AT, placeOn, RULERS, wordFor } from "@/lib/speed/scale";
import { isWaiting, SpeedStore } from "@/lib/speed/speed-store";
import { fitBlock } from "@/lib/type/fit-block";
import { NARROWEST, textWidth, WIDEST } from "@/lib/type/fit";

const ready = (device: string) => ({ state: "ready", result: { device, score: 90, lcp: 1, tbt: 1, cls: 0, field: null, ideas: [] } });
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe("Google's test in the browser", () => {
  it("asks for both devices and shows each answer when it arrives", async () => {
    const asked: string[] = [];
    const store = new SpeedStore(async (input) => {
      asked.push(String(input));
      return Response.json(ready(String(input).includes("mobile") ? "mobile" : "desktop"));
    });
    store.start("https://example.com/?a=1&b=2");
    expect(isWaiting(store.snapshot())).toBe(true);
    await settle();
    expect(asked).toHaveLength(2);
    expect(new URL(asked[0], "https://x.example").searchParams.get("url")).toBe("https://example.com/?a=1&b=2");
    expect(isWaiting(store.snapshot())).toBe(false);
  });

  it("explains itself when the answer is lost or makes no sense", async () => {
    const answers = [() => Promise.reject(new Error("offline")), () => Promise.resolve(new Response("<html>502"))];
    const store = new SpeedStore(async () => answers.shift()!());
    store.start("https://example.com/");
    await settle();
    expect(store.snapshot().mobile).toMatchObject({ state: "unavailable", title: "The connection broke" });
    expect(store.snapshot().desktop).toMatchObject({ state: "unavailable" });
  });

  it("forgets late answers after it was stopped", async () => {
    const store = new SpeedStore(async () => Response.json(ready("mobile")));
    store.start("https://example.com/");
    store.stop();
    await settle();
    expect(store.snapshot()).toMatchObject({ url: "", mobile: null });
  });
});

describe("the rulers", () => {
  it("put the good limit of every measure under the string", () => {
    for (const ruler of RULERS) {
      expect(placeOn(ruler, 0)).toBe(0);
      expect(placeOn(ruler, ruler.good)).toBe(GOOD_AT);
      expect(placeOn(ruler, ruler.poor)).toBe(70);
      expect(placeOn(ruler, ruler.poor * 100)).toBe(100);
      expect(wordFor(ruler, ruler.good)).toBe("good");
      expect(wordFor(ruler, ruler.poor + 1)).toBe("poor");
    }
  });
});

describe("headings that fill their column", () => {
  it("stretch every line to the same width in one size", () => {
    const lines = ["What it", "cannot see"];
    const { size, widths } = fitBlock(lines);
    lines.forEach((line, index) => expect(textWidth(line, widths[index]) * size).toBeCloseTo(1, 1));
  });

  it("never leave the width axis of the typeface, also with odd lines", () => {
    for (const lines of [["I"], ["I", "a very long line of words that goes on"], ["日本語のとても長い見出し"]]) {
      const { size, widths } = fitBlock(lines, { largest: 0.4 });
      expect(size).toBeLessThanOrEqual(0.4);
      for (const width of widths) expect(width >= NARROWEST && width <= WIDEST).toBe(true);
      expect(Math.max(...lines.map((line, index) => textWidth(line, widths[index]) * size))).toBeLessThanOrEqual(1.001);
    }
  });
});
