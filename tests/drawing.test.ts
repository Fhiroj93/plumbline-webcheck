import { describe, expect, it } from "vitest";
import sample from "@/data/sample-report.json";
import { describeDrawing, layoutDrawing, type Drawing } from "@/lib/drawing/layout";
import { placeMarkers, spread } from "@/lib/drawing/markers";
import { HtmlPage } from "@/lib/html/page";
import { buildOutline } from "@/lib/survey/outline";
import type { Outline, Report } from "@/lib/survey/types";

const report = sample as unknown as Report;
const outlineOf = (html: string): Outline => buildOutline(new HtmlPage(html), new URL("https://example.com/")).outline;
const draw = (html: string) => layoutDrawing({ outline: outlineOf(html) });
const texts = (drawing: Drawing) => drawing.parts.flatMap((part) => part.shapes.flatMap((shape) => (shape.kind === "text" ? [shape] : [])));

describe("the drawing of a page", () => {
  it("shows the whole sample with its real words", () => {
    const drawing = layoutDrawing(report);
    expect(drawing.leftOut).toBe(0);
    expect(drawing.parts.filter((part) => typeof part.id === "number")).toHaveLength(report.outline.blocks.length);
    expect(texts(drawing).map((shape) => shape.text)).toEqual(expect.arrayContaining(["Marigold Bakery", "Cardamom buns", "Send me the list"]));
  });

  it("keeps every part inside the sheet and above the ground", () => {
    const drawing = layoutDrawing(report);
    for (const part of drawing.parts.filter((item) => typeof item.id === "number")) {
      expect(part.box.x).toBeGreaterThanOrEqual(0);
      expect(part.box.x + part.box.w).toBeLessThanOrEqual(drawing.width);
      expect(part.box.y + part.box.h).toBeLessThanOrEqual(drawing.ground);
    }
  });

  it("keeps small labels readable on a phone", () => {
    const phone = { tall: 1.5, across: 370 };
    const drawing = layoutDrawing(report, phone);
    const unit = phone.across / drawing.view.w;
    for (const shape of texts(drawing)) expect(shape.size * unit).toBeGreaterThan(9);
  });

  it("gives two different pages two different drawings", () => {
    const [a, b] = [draw("<h1>Fresh bread</h1><p>We bake every morning at six.</p>"), draw("<h1>Old maps</h1><img src=a.png width=400 height=300>")];
    expect(JSON.stringify(a.parts)).not.toBe(JSON.stringify(b.parts));
  });

  it("leaves out the middle of a long page, says how much, and keeps the footer", () => {
    const sections = Array.from({ length: 80 }, (_, i) => `<section><h2>Part ${i}</h2><p>Some words about this part of the page.</p></section>`).join("");
    const drawing = draw(`<h1>Long</h1>${sections}<footer><a href=/a>A</a><a href=/b>B</a></footer>`);
    expect(drawing.leftOut).toBeGreaterThan(100);
    expect(texts(drawing).some((shape) => shape.text === `${drawing.leftOut} more parts not drawn`)).toBe(true);
    expect(drawing.view.h / drawing.view.w).toBeLessThan(1.42);
    expect(drawing.parts.some((part) => part.shapes.length && part.id === Math.max(...drawing.parts.flatMap(({ id }) => (typeof id === "number" ? [id] : []))))).toBe(true);
  });

  it("says that a page is empty when only JavaScript fills it", () => {
    const drawing = draw(`<title>App</title><div id="root"></div>`);
    expect(texts(drawing).map((shape) => shape.text)).toContain("JavaScript runs");
    expect(describeDrawing({ outline: outlineOf(`<div id="root"></div>`) })).toContain("empty until its JavaScript runs");
  });

  it("mirrors a page that reads from right to left, but never its words", () => {
    const drawing = draw(`<html dir="rtl"><body><h1>أهلا وسهلا</h1><p>نص قصير هنا للتجربة</p></body></html>`);
    expect(drawing.isMirrored).toBe(true);
    const title = texts(drawing).find((shape) => shape.text.includes("أهلا"));
    expect(title?.anchor).toBe("end");
    expect(title?.x).toBeGreaterThan(drawing.width / 2);
  });

  it("survives nonsense", () => {
    for (const html of ["", "<table><tr><td>", "<h1>" + "w".repeat(5000), "<img width=99999 height=1><img width=1 height=99999>", "<ul>" + "<li>x".repeat(900), "<form><input><input><input>"]) {
      const drawing = draw(html);
      expect(drawing.view.h).toBeGreaterThan(200);
      expect(JSON.stringify(drawing)).not.toMatch(/NaN|Infinity|null/);
    }
  });
});

describe("the markers", () => {
  const drawing = layoutDrawing(report);
  const markers = placeMarkers(drawing, report.findings);

  it("gives every finding that costs points one marker, with its number in the list", () => {
    const counted = report.findings.filter((finding) => finding.severity !== "note");
    expect(markers).toHaveLength(counted.length);
    for (const marker of markers) expect(report.findings[marker.number - 1].id).toBe(marker.id);
  });

  it("never lets two markers touch", () => {
    for (const a of markers) for (const b of markers) if (a !== b && a.x === b.x) expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.size * 2);
  });

  it("spreads marks as little as needed and stays between the limits", () => {
    expect(spread([10, 10, 100], 0, 200, 20)).toEqual([10, 30, 100]);
    expect(spread([95, 98, 99], 0, 100, 20)).toEqual([60, 80, 100]);
    expect(spread(Array(30).fill(50), 0, 100, 20).every((y) => y > -0.001 && y < 100.001)).toBe(true);
  });
});
