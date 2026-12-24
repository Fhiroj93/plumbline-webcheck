import { describe, expect, it } from "vitest";
import { HtmlPage } from "@/lib/html/page";
import { buildOutline } from "@/lib/survey/outline";

const outlineOf = (body: string, head = "") => {
  const page = new HtmlPage(`<!doctype html><html lang="en"><head><title>Shop</title>${head}</head><body>${body}</body></html>`);
  return { page, ...buildOutline(page, new URL("https://www.shop.example/")) };
};
const kinds = (body: string) => outlineOf(body).outline.blocks.map((block) => block.kind);
const card = (name: string) => `<div class="card"><img src="/a.jpg" width="300" height="200"><h3>${name}</h3><p>Two words</p></div>`;

describe("the outline of a page", () => {
  it("keeps the order and the real words", () => {
    const { outline } = outlineOf("<nav><a href=/a>Menu</a><a href=/b>Cakes</a><a href=/c>Visit</a></nav><h1>Warm bread</h1><p>By seven, every morning.</p><img src=a.jpg width=1600 height=800>");
    expect(outline.blocks).toMatchObject([
      { kind: "nav", labels: ["Menu", "Cakes", "Visit"], brand: "shop.example" },
      { kind: "heading", level: 1, text: "Warm bread" },
      { kind: "text", words: [2, 6, 5, 8], total: 4 },
      { kind: "image", ratio: 2, size: "1600 × 800", alt: "missing" },
    ]);
  });

  it("sees cards as one grid, and sections of a page as sections", () => {
    const { outline } = outlineOf(`<div class="grid">${card("Rye")}${card("Oat")}${card("Corn")}</div>`);
    expect(outline.blocks).toMatchObject([{ kind: "grid", columns: 3, count: 3, items: [{ heading: "Rye", words: 2, ratio: 1.5 }, {}, {}] }]);
    expect(kinds("<main><div class=block><h2>Bread</h2><p>One</p></div><div class=block><h2>Cakes</h2><p>Two</p></div></main>")).toEqual(["heading", "text", "heading", "text"]);
  });

  it("draws a list of articles in one column", () => {
    const { outline } = outlineOf(`<div class="flex flex-col">${"<a href=/x><article><h2>A title</h2><p>Some words</p></article></a>".repeat(9)}</div>`);
    expect(outline.blocks).toMatchObject([{ kind: "grid", columns: 1, count: 9 }]);
  });

  it("names the top row of a menu, not what is folded away in it", () => {
    const panel = (name: string) => `<li><button aria-expanded="false">${name}</button><div>${"<a href=/deep>Deep link</a>".repeat(5)}</div></li>`;
    expect(outlineOf(`<header><a href="/"><img alt="Shop logo"></a><nav><ul>${panel("Products")}${panel("Prices")}<li><a href=/help>Help</a></li></ul></nav></header>`).outline.blocks[0]).toMatchObject({ labels: ["Products", "Prices", "Help"], brand: "Shop" });
  });

  it("counts the same menu, sent twice, as one", () => {
    const menu = "<nav><a href=/a>Menu</a><a href=/b>Cakes</a><a href=/c>Visit</a></nav>";
    expect(kinds(`${menu}<h1>Bread</h1>${menu}${menu}`)).toEqual(["nav", "heading", "nav"]);
  });

  it("leaves out what only phones or screen readers get", () => {
    expect(kinds('<h1 class="sr-only">Hidden</h1><h2>Seen</h2><div class="md:hidden"><p>Phone menu text here</p></div><div class="hidden md:block"><p>Large screens</p></div>')).toEqual(["heading", "text"]);
  });

  it("opens layout tables and keeps data tables", () => {
    expect(kinds("<table><tr><td><img src=nav.gif width=69 height=399></td><td><p>Essays and more</p></td></tr></table>")).toEqual(["image", "text"]);
    expect(outlineOf("<table><tr><th>Day</th><th>Open</th></tr><tr><td>Mon</td><td>7</td></tr></table>").outline.blocks).toMatchObject([{ kind: "table", rows: 2, columns: 2 }]);
  });

  it("has nothing to draw for an empty page, and never fails", () => {
    expect(kinds("")).toEqual([]);
    expect(kinds('<div id="root"></div>')).toEqual([]);
    expect(outlineOf("<b>".repeat(5000)).outline.blocks).toEqual([]);
  });

  it("draws the frames of a page made of frames", () => {
    const page = new HtmlPage("<html><head><title>Old</title></head><frameset rows='50,*'><frame src=a.html><frame src=b.html></frameset></html>");
    expect(buildOutline(page, new URL("https://old.example/")).outline.blocks).toMatchObject([{ kind: "media", type: "frame" }, { kind: "media", type: "frame" }]);
  });

  it("stops at a limit and says how much it left out", () => {
    const { outline } = outlineOf("<h2>One</h2><p>text</p><h3>Two</h3><p>text</p>".repeat(100));
    expect(outline.blocks).toHaveLength(160);
    expect(outline.dropped).toBe(240);
  });

  it("finds the block of any element, or the one before it", () => {
    const { page, blockAt } = outlineOf('<h1>Bread</h1><p>See <a id="in" href="/x">the list</a></p><span id="after"></span>');
    expect(blockAt(page.byId("in")!)).toBe(1);
    expect(blockAt(page.byId("after")!)).toBe(1);
  });
});
