import { isField } from "@/lib/html/names";
import { closest, collapse, countWords, isHidden, shorten, textOf, type El, type HtmlPage } from "@/lib/html/page";
import { visibleText } from "./facts";
import { brandOf, childElements, columnsOf, gridItem, HEADING, isCentered, isOutOfSight, isPicture, isSection, isTiny, looksLikeButton, navLabels, once, ratioOf, repeatedItems, role, SKIP, wordLengths } from "./outline-parts";
import type { Block, BlockShape, Outline } from "./types";

/**
 * Turns a page into the list of parts that the drawing is made of: its real headings, pictures,
 * lists, columns and forms, in the order they appear. Two pages never give the same list.
 */

const MAX_BLOCKS = 160;
/** Enough for a drawing. Without a limit, a page with thousands of nested tags could keep us busy for minutes. */
const LONGEST_TEXT = 20_000;
const INLINE = /^(a|b|i|em|strong|span|code|font|small|time|mark|abbr|u|tt)$/;

class OutlineBuilder {
  readonly blocks: Block[] = [];
  /** The range of elements each block was made from, to find the block of a finding later. */
  readonly ranges: { from: number; to: number; id: number }[] = [];
  dropped = 0;
  section = 0;

  constructor(
    private readonly page: HtmlPage,
    private readonly host: string,
  ) {}

  private join(block: Block, el: El) {
    this.ranges.push({ from: el.index, to: el.end, id: block.id });
  }

  add(el: El, shape: BlockShape) {
    // Once something is left out, nothing after it may join the last part we drew.
    if (this.dropped) return void this.dropped++;
    const previous = this.blocks.at(-1);
    // The same heading twice in a row is one heading, prepared twice for an animation.
    if (shape.kind === "heading" && previous?.kind === "heading" && previous.text === shape.text) return this.join(previous, el);
    if (previous && previous.section === this.section) {
      // Paragraphs in a row become one block of text, buttons in a row become one row of buttons.
      if (shape.kind === "text" && previous.kind === "text" && previous.total < 160) {
        previous.words.push(0, ...shape.words);
        previous.words.length = Math.min(previous.words.length, 220);
        previous.total += shape.total;
        return this.join(previous, el);
      }
      if (shape.kind === "buttons" && previous.kind === "buttons" && previous.labels.length < 4) {
        previous.labels.push(...shape.labels);
        return this.join(previous, el);
      }
    }
    if (this.blocks.length >= MAX_BLOCKS) {
      this.dropped++;
      return;
    }
    const block: Block = { id: this.blocks.length, section: this.section, ...(isCentered(el) ? { align: "center" as const } : {}), ...shape };
    this.blocks.push(block);
    this.join(block, el);
  }

  /** True while we are still at the top of the page, where lists of links are menus. */
  private get isAtTop() {
    return this.blocks.every((block) => block.kind === "nav");
  }

  nav(el: El) {
    const { page } = this;
    const links = page.inside(el, "a").filter((link) => link.attrs.has("href") && !isHidden(link)).length;
    const previous = this.blocks.at(-1);
    // The name belongs in the first bar of the page. Later menus are drawn without one.
    const brand = previous && this.blocks.some((block) => block.kind === "nav") && !this.isAtTop ? "" : brandOf(page, el, this.host);
    const labels = navLabels(page, el).filter((name) => name !== brand).slice(0, 9);
    if (previous?.kind === "nav") {
      // The same menu twice is one menu, sent once for large and once for small screens.
      if (labels.length && labels.filter((name) => previous.labels.includes(name)).length >= labels.length / 2) return this.join(previous, el);
      // A menu directly after a menu belongs to the same bar at the top of the page.
      if (this.isAtTop) {
        previous.links += links;
        if (previous.labels.length < 3 && labels.length > previous.labels.length) previous.labels = labels;
        return this.join(previous, el);
      }
    }
    this.add(el, { kind: "nav", links, labels, brand });
  }

  footer(el: El) {
    const lists = this.page.inside(el, "ul", "ol", "nav").map((list) => childElements(list).filter((item) => this.page.inside(item, "a").length || item.tag === "a").length).filter((size) => size > 1);
    const links = this.page.inside(el, "a").length;
    this.add(el, { kind: "footer", columns: (lists.length ? lists : [links]).slice(0, 6), links });
  }

  form(el: El) {
    const fields = this.page.inside(el).filter((item) => !item.svg && isField(item) && !isHidden(item));
    if (!fields.length) return false;
    const button = this.page.inside(el, "button", "input").find((item) => item.tag === "button" || item.attrs.get("type") === "submit");
    const nameOf = (item: El) => ["placeholder", "aria-label", "name"].map((key) => collapse(item.attrs.get(key) ?? "")).find(Boolean) ?? item.tag;
    this.add(el, { kind: "form", fields: fields.slice(0, 7).map((item) => shorten(nameOf(item), 24)), button: button ? shorten(button.attrs.get("value") ?? textOf(button), 20) : "" });
    return true;
  }

  private list(el: El): boolean {
    const { page } = this;
    const entries = childElements(el).filter((item) => !isHidden(item));
    if (page.inside(el, "h1", "h2", "h3", "h4", "p", "form", "table").length || page.inside(el).some(isPicture)) return false;
    const text = textOf(el);
    if (!entries.length || !text) return true;
    const isLinks = page.inside(el, "a").length >= entries.length;
    if (isLinks && this.isAtTop) this.nav(el);
    else if (entries.length === 1) this.add(el, { kind: "text", words: wordLengths(text, 60), total: countWords(text) });
    else this.add(el, { kind: "list", items: entries.slice(0, 14).map((item) => Math.min(30, countWords(textOf(item)))), total: entries.length, links: isLinks });
    return true;
  }

  private table(el: El): boolean {
    const { page } = this;
    const rows = page.inside(el, "tr");
    const cells = rows.length ? page.inside(rows[0], "td", "th").length : 0;
    // Old pages use tables for their layout. Those are opened up, and their parts are drawn instead.
    if (rows.length < 2 || cells < 2 || page.inside(el, "table", "h1", "h2", "img", "p").length) return false;
    this.add(el, { kind: "table", rows: Math.min(60, rows.length), columns: Math.min(8, cells) });
    return true;
  }

  private startsTopBar(el: El): boolean {
    if (closest(el, (item) => item.tag === "article" || item.tag === "main")) return false;
    return el.tag === "header" && !this.page.inside(el, "h1", "h2").some((item) => !isOutOfSight(item)) && this.page.inside(el, "a").length >= 2;
  }

  /** Returns true when the element became a block and its children need no visit. */
  take(el: El): boolean {
    const { page } = this;
    if (HEADING.test(el.tag)) {
      const text = textOf(el, { images: true });
      if (text) this.add(el, { kind: "heading", level: Number(el.tag[1]), text: shorten(once(text), 120) });
      return Boolean(text);
    }
    if (el.tag === "nav" || role(el) === "navigation") {
      if (page.inside(el, "a").length) this.nav(el);
      return true;
    }
    if (this.startsTopBar(el)) {
      this.nav(el);
      return true;
    }
    if ((el.tag === "footer" || role(el) === "contentinfo") && !closest(el, (item) => ["article", "main", "blockquote"].includes(item.tag))) {
      this.section++;
      this.footer(el);
      return true;
    }
    if (el.tag === "form") return this.form(el);
    if (isPicture(el)) {
      const alt = el.attrs.get("alt");
      this.add(el, { kind: "image", ...ratioOf(el), alt: el.tag === "svg" || alt ? "given" : alt === undefined ? "missing" : "empty" });
      return true;
    }
    if (["video", "iframe", "frame", "canvas", "object", "embed", "applet"].includes(el.tag)) {
      if (!isTiny(el)) this.add(el, { kind: "media", type: el.tag === "video" ? "video" : el.tag === "canvas" ? "canvas" : "frame", ratio: ratioOf(el).ratio });
      return true;
    }
    if (el.tag === "pre") {
      const source = el.children.map((child) => (typeof child === "string" ? child : page.html.slice(child.from, child.to))).join("");
      this.add(el, { kind: "code", lines: Math.min(40, source.split("\n").length) });
      return true;
    }
    if (el.tag === "table") return this.table(el);
    if (looksLikeButton(el)) {
      const text = textOf(el, { images: true });
      if (text && text.length <= 32 && !/^(skip|jump) (to|past)\b/i.test(text)) this.add(el, { kind: "buttons", labels: [shorten(text, 22)] });
      return true;
    }
    const items = repeatedItems(page, el);
    if (items) {
      this.add(el, { kind: "grid", columns: columnsOf(page, el, items), count: items.length, items: items.slice(0, 12).map((item) => gridItem(page, item)) });
      return true;
    }
    if (["ul", "ol", "dl"].includes(el.tag)) return this.list(el);
    if (["p", "blockquote", "address", "figcaption", "dd"].includes(el.tag) && !page.inside(el, "h1", "h2", "h3", "ul", "ol", "table", "form").length) {
      const text = textOf(el);
      if (text) this.add(el, { kind: "text", words: wordLengths(text, 110), total: countWords(text) });
      return !page.inside(el).some((item) => isPicture(item) || item.tag === "iframe" || item.tag === "video");
    }
    return false;
  }

  /** Text that stands directly in a <div> or a table cell, as on many old and many very new pages. */
  looseText(el: El) {
    const own = collapse(el.children.map((child) => (typeof child === "string" ? child : INLINE.test(child.tag) && !looksLikeButton(child) && !isOutOfSight(child) ? textOf(child, { max: LONGEST_TEXT }) : " ")).join("").slice(0, LONGEST_TEXT));
    const total = countWords(own);
    if (total < 4) return;
    // A row of short links at the top is a menu, even when the page never says so.
    const links = this.page.inside(el, "a").filter((link) => link.attrs.has("href"));
    const linkWords = links.slice(0, 200).reduce((sum, link) => sum + countWords(textOf(link, { max: 200 })), 0);
    if (this.isAtTop && links.length >= 4 && linkWords >= total * 0.6 && linkWords / links.length < 3) this.nav(el);
    else this.add(el, { kind: "text", words: wordLengths(own, 110), total });
  }

  build(root: El) {
    const stack: El[] = [root];
    while (stack.length) {
      const el = stack.pop() as El;
      if (SKIP.has(el.tag) || (el !== root && (isOutOfSight(el) || (el.svg && el.tag !== "svg")))) continue;
      if (el !== root && this.take(el)) continue;
      if (el.tag === "svg") continue;
      if (isSection(el) || el.parent?.tag === "main" || el.parent === root) this.section++;
      if (!INLINE.test(el.tag) && !["label", "body", "html"].includes(el.tag)) this.looseText(el);
      const children = childElements(el);
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
  }
}

export interface OutlineResult {
  outline: Outline;
  /** Finds the block an element was drawn in, or the closest block before it. */
  blockAt(el: El): number | undefined;
}

export function buildOutline(page: HtmlPage, url: URL): OutlineResult {
  const builder = new OutlineBuilder(page, url.host);
  // A page of frames has no body. Its frames are what there is to draw.
  builder.build(page.first("body") ?? page.first("frameset") ?? page.root);
  const { blocks, ranges } = builder;
  const outline: Outline = {
    title: collapse(page.tags("title").map((el) => el.children.filter((child) => typeof child === "string").join(" ")).join(" ")).slice(0, 160),
    address: url.host.replace(/^www\./, "") + (url.pathname === "/" ? "" : url.pathname),
    rightToLeft: (page.first("html")?.attrs.get("dir") ?? page.body.attrs.get("dir") ?? "").toLowerCase() === "rtl",
    blocks,
    dropped: builder.dropped,
    elements: page.elements.length,
    words: countWords(visibleText(page)),
    links: page.tags("a").filter((el) => el.attrs.has("href")).length,
    images: page.tags("img").length,
  };
  return {
    outline,
    blockAt(el) {
      let best: { size: number; id: number } | undefined;
      let before: number | undefined;
      for (const range of ranges) {
        if (range.from <= el.index && el.index < range.to) {
          const size = range.to - range.from;
          if (!best || size < best.size) best = { size, id: range.id };
        } else if (range.from <= el.index) before = range.id;
      }
      return best?.id ?? before ?? blocks[0]?.id;
    },
  };
}
