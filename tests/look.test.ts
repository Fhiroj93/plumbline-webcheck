import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readTemplateLook } from "@/lib/checks/template-look";
import { findTechnologies } from "@/lib/survey/technologies";
import { byEffect, judge, leanFrom, leanOf, overallScore, POINTS, scoreAreas, verdictWords } from "@/lib/survey/score";
import { AREAS } from "@/data/areas";
import type { Finding } from "@/lib/survey/types";
import { factsFrom, inPage } from "./helpers/facts";

const fixture = (name: string) => readFileSync(path.resolve(import.meta.dirname, "fixtures", name), "utf8");
const look = (html: string, changes?: Parameters<typeof factsFrom>[1]) => {
  const facts = factsFrom(html, changes);
  return readTemplateLook(facts, findTechnologies(facts));
};

describe("template look", () => {
  it("sees the usual signs of a kit, each with evidence and another idea", () => {
    const { signs, score } = look(fixture("template.html"));
    expect(signs.map((sign) => sign.id)).toEqual(expect.arrayContaining(["leftovers", "violet-gradient", "gradient-text", "three-cards", "phrases"]));
    expect(score).toBeGreaterThan(70);
    expect(score).toBeLessThanOrEqual(100);
    for (const sign of signs) expect([sign.evidence.length > 0, sign.idea.length > 20], sign.id).toEqual([true, true]);
  });

  it("finds nothing on a page with its own voice", () => {
    expect(look(fixture("marigold.html"), { css: fixture("marigold.css") })).toMatchObject({ score: 0, signs: [] });
    expect(look(fixture("good.html")).score).toBe(0);
  });

  it("does not judge one single word", () => {
    expect(look(inPage("<p>A seamless pipe has no weld. We sell them by the metre.</p>")).score).toBeLessThan(15);
  });

  it("does not take filler text in a code example for a leftover", () => {
    expect(look(inPage("<p>Write this:</p><pre>Lorem ipsum</pre>")).signs).toEqual([]);
  });
});

describe("built with", () => {
  const names = (html: string, headers = {}) => findTechnologies(factsFrom(html, { headers })).map((tech) => tech.name);
  it("reads headers, tags and file names, and shows where it saw them", () => {
    expect(names('<meta name="generator" content="WordPress 6.8"><link rel=stylesheet href="/wp-content/themes/a/style.css">')).toContain("WordPress");
    expect(names('<script src="/_next/static/chunks/main.js"></script>', { "x-vercel-id": "bom1::abc" })).toEqual(expect.arrayContaining(["Next.js", "Vercel"]));
    for (const tech of findTechnologies(factsFrom(fixture("template.html")))) expect(tech.evidence.length, tech.name).toBeGreaterThan(3);
  });
  it("does not guess from words in the text", () => {
    expect(names("<p>We used to run WordPress, React and Shopify. Now we use a pencil.</p>")).toEqual([]);
  });
});

describe("the maths of the lean", () => {
  const finding = (area: Finding["area"], severity: Finding["severity"]) => ({ area, severity });
  const everywhere = AREAS.map((area) => ({ area: area.id }));

  it("starts straight and never goes past 12 degrees", () => {
    expect(judge([], everywhere)).toMatchObject({ overall: 100, lean: 0 });
    const worst = AREAS.flatMap((area) => Array.from({ length: 9 }, () => finding(area.id, "high")));
    expect(judge(worst, []).lean).toBeCloseTo(12);
    expect(leanOf(68.4)).toBeCloseTo(3.79, 2);
  });

  it("has weights that add up to 100", () => {
    expect(AREAS.reduce((sum, area) => sum + area.weight, 0)).toBe(100);
  });

  it("leaves out an area that could not be checked", () => {
    const areas = scoreAreas([finding("search", "high")], [{ area: "access" }]);
    expect(areas.find((area) => area.id === "links")?.score).toBeNull();
    expect(overallScore(areas)).toBeCloseTo((75 + 100) / 2);
    expect(overallScore(scoreAreas([], []))).toBe(0);
  });

  it("gives every finding the degrees that it really adds", () => {
    const findings = [finding("search", "high"), finding("safety", "medium"), finding("links", "note")];
    const { areas, lean } = judge(findings, everywhere);
    expect(findings.reduce((sum, item) => sum + leanFrom(item, areas), 0)).toBeCloseTo(lean, 5);
    expect(leanFrom(findings[2], areas)).toBe(POINTS.note);
  });

  it("puts the biggest effect first", () => {
    const { areas } = judge([], everywhere);
    const list = [finding("ai", "high"), finding("search", "medium"), finding("links", "high")] as Finding[];
    expect([...list].sort(byEffect(areas)).map((item) => item.area)).toEqual(["links", "search", "ai"]);
  });

  it("has a sentence for every lean", () => {
    for (let lean = 0; lean <= 12; lean += 0.1) expect(verdictWords(lean)).toMatch(/\.$/);
  });
});
