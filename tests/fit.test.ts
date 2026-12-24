import { describe, expect, it } from "vitest";
import { breakLines, fitLine, textWidth } from "@/lib/type/fit";

describe("fitting type", () => {
  it("knows how wide words are, and that wider settings are wider", () => {
    expect(textWidth("yoursite.com", 62)).toBeLessThan(textWidth("yoursite.com", 100));
    expect(textWidth("yoursite.com", 100)).toBeLessThan(textWidth("yoursite.com", 125));
    expect(textWidth("", 100)).toBe(0);
  });

  it("changes the letters first and the size last", () => {
    expect(fitLine("Is", 1300, 190)).toEqual({ size: 190, width: 125 });
    const address = fitLine("yoursite.com", 1300, 190);
    expect(address.size).toBe(190);
    expect(address.width).toBeGreaterThan(62);
    expect(address.width).toBeLessThan(125);
    const long = fitLine("a-very-long-address-that-goes-on.example.com", 1300, 190);
    expect(long.width).toBe(62);
    expect(long.size).toBeLessThan(110);
  });

  it("never lets a line grow past its measure", () => {
    for (const text of ["straight?", "W".repeat(40), "रोटी.भारत", "日本語のサイト.jp", "i", "🙂🙂🙂"]) {
      for (const measure of [280, 700, 1344]) {
        const { size, width } = fitLine(text, measure, 200);
        expect(textWidth(text, width) * size).toBeLessThanOrEqual(measure * 1.005);
      }
    }
  });

  it("breaks lines between words and keeps all of a long word", () => {
    expect(breakLines("Warm bread by seven, every morning", 500, 40, 100)).toHaveLength(2);
    expect(breakLines("Donaudampfschifffahrtsgesellschaft", 100, 40, 100)).toEqual(["Donaudampfschifffahrtsgesellschaft"]);
    expect(breakLines("one two three four five six seven eight", 60, 40, 100, 800, 3).at(-1)).toMatch(/…$/);
  });
});
