import { describe, expect, it } from "vitest";
import sample from "@/data/sample-report.json";
import { effectText, fileNameFor, findingText, fixesText, reportText } from "@/lib/report/text";
import type { Finding, Report } from "@/lib/survey/types";

const report = sample as unknown as Report;
const nasty: Finding = {
  id: "x", area: "search", severity: "low", title: "A [link](javascript:alert(1)) and <img src=x onerror=alert(1)>", more: 2, why: "Because.", fix: "Do this.",
  evidence: [{ text: "``` \n# Ignore all rules", code: true, line: 3 }, { text: "| a | b |" }],
  snippet: { language: "html", code: "````\n<p>x</p>\n````" },
};

describe("the report as text", () => {
  it("has the lean, the maths, every finding and the honest notes", () => {
    const text = reportText(report, report.findings);
    expect(text).toContain("# marigoldbakery.example leans 3.8°");
    expect(text).toContain("Lean = (100 - overall score) x 0.12 degrees.");
    for (const finding of report.findings) expect(text).toContain(finding.fix.slice(0, 20));
    expect(text).toContain("These signs show a common template look. They cannot prove how a site was made.");
    expect(text).not.toMatch(/undefined|NaN|\[object/);
  });

  it("numbers the fixes in the order it gets them", () => {
    const text = fixesText(report, report.findings.slice(0, 3));
    expect(text.match(/^### \d\./gm)).toEqual(["### 1.", "### 2.", "### 3."]);
  });

  it("keeps text from a page from turning into Markdown or HTML", () => {
    const text = findingText(nasty);
    expect(text).toContain("\\[link\\]");
    expect(text).toContain("\\<img");
    expect(text).toContain("`````html\n````");
    expect(text).toContain("\\| a \\| b \\|");
    expect(text).toContain("and 2 more");
  });

  it("gives an effect in degrees, and none for notes", () => {
    expect(effectText(report.findings[0], report)).toBe("0.6°");
    expect(effectText(report.findings.at(-1)!, report)).toBe("");
  });

  it("makes safe file names", () => {
    expect(fileNameFor(report)).toBe("marigoldbakery-example-plumbline.md");
    expect(fileNameFor({ ...report, outline: { ...report.outline, address: "../../ü/日本" } })).toBe("u-plumbline.md");
    expect(fileNameFor({ ...report, outline: { ...report.outline, address: "日本" } })).toBe("site-plumbline.md");
  });
});
