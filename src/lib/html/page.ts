import { parse, type DefaultTreeAdapterTypes as Tree } from "parse5";

/**
 * A light, read-only copy of a web page that the checks can ask questions.
 *
 * parse5 reads HTML by the same rules as a browser, so a broken page gives us the same elements a
 * visitor's browser would build. We copy its tree into plain objects that also know which line of
 * the source they came from, because a finding without a line number is hard to act on.
 */
export interface El {
  /** Position in the document, counting only elements. */
  index: number;
  /** Index after the last element inside this one, so "everything inside" is a range. */
  end: number;
  tag: string;
  attrs: Map<string, string>;
  parent: El | null;
  children: (El | string)[];
  line: number;
  /** Where the start tag sits in the source. Both are 0 when the browser added the element itself. */
  from: number;
  to: number;
  svg: boolean;
  /** Hidden in the HTML itself, or inside something that is. Hiding done by a style sheet or a script cannot be seen from here. */
  hidden: boolean;
  /** Kept away from screen readers with aria-hidden, itself or by a parent. */
  silent: boolean;
}

/** Text inside these is never shown to a visitor. */
const SILENT = new Set(["script", "style", "template", "noscript", "noframes", "head", "title", "textarea", "select", "object", "svg"]);
/** Real pages have a few thousand elements. After this many we stop reading. */
const MOST_ELEMENTS = 60_000;
/**
 * Browsers stop nesting after 512 levels and put deeper elements next to each other. We stop earlier.
 * No real page needs it, and it keeps a page that was made to be slow from being slow.
 */
const DEEPEST = 160;

type Source = Tree.Element & { sourceCodeLocation?: { startLine: number; startTag?: { startOffset: number; endOffset: number }; startOffset: number; endOffset: number } | null };

export const collapse = (text: string) => text.replace(/\s+/g, " ").trim();
export const shorten = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export class HtmlPage {
  readonly elements: El[] = [];
  readonly root: El;
  /** Without a proper doctype, browsers imitate the layout bugs of the 1990s. */
  readonly quirks: boolean;
  /** True when the page has more elements than we read. */
  isCut = false;
  private readonly tagIndex = new Map<string, El[]>();
  private readonly idIndex = new Map<string, El[]>();

  constructor(readonly html: string) {
    const document = parse(html, { sourceCodeLocationInfo: true });
    this.quirks = document.mode === "quirks";
    this.root = { index: -1, end: 0, tag: "#document", attrs: new Map(), parent: null, children: [], line: 0, from: 0, to: 0, svg: false, hidden: false, silent: false };
    this.copy(document);
    this.root.end = this.elements.length;
    for (const el of this.elements) {
      const known = this.tagIndex.get(el.tag);
      if (known) known.push(el);
      else this.tagIndex.set(el.tag, [el]);
      const id = el.attrs.get("id");
      if (id) this.idIndex.set(id, [...(this.idIndex.get(id) ?? []), el]);
    }
  }

  /** Written as a loop with its own stack: some real pages nest thousands of tags deep. */
  private copy(document: Tree.Document) {
    const stack: { nodes: Tree.ChildNode[]; at: number; owner: El; depth: number }[] = [{ nodes: document.childNodes, at: 0, owner: this.root, depth: 0 }];
    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (this.elements.length >= MOST_ELEMENTS && frame.at < frame.nodes.length) this.isCut = true;
      if (frame.at >= frame.nodes.length || this.isCut) {
        frame.owner.end = this.elements.length;
        stack.pop();
        continue;
      }
      const node = frame.nodes[frame.at++];
      if (node.nodeName === "#text") {
        frame.owner.children.push((node as Tree.TextNode).value);
      } else if ("tagName" in node) {
        const el = this.element(node as Source, frame.owner);
        frame.owner.children.push(el);
        this.elements.push(el);
        const isDeepest = frame.depth >= DEEPEST;
        // Too deep: what is inside this element becomes its neighbour.
        if (isDeepest) el.end = this.elements.length;
        stack.push({ nodes: childrenOf(node), at: 0, owner: isDeepest ? frame.owner : el, depth: frame.depth + (isDeepest ? 0 : 1) });
      }
    }
  }

  private element(node: Source, parent: El): El {
    const place = node.sourceCodeLocation;
    const start = place?.startTag ?? place;
    const attrs = new Map(node.attrs.map((attr) => [attr.prefix ? `${attr.prefix}:${attr.name}` : attr.name, attr.value]));
    return {
      index: this.elements.length,
      end: 0,
      tag: node.tagName,
      attrs,
      parent,
      children: [],
      line: place?.startLine ?? 0,
      from: start?.startOffset ?? 0,
      to: start?.endOffset ?? 0,
      svg: node.namespaceURI === "http://www.w3.org/2000/svg" && node.tagName !== "svg",
      hidden: parent.hidden || hides(node.tagName, attrs),
      silent: parent.silent || attrs.get("aria-hidden") === "true",
    };
  }

  /** All elements with one of these names, in document order. Parts of drawings (such as an SVG <title>) are left out. */
  tags(...names: string[]): El[] {
    const lists = names.map((name) => (this.tagIndex.get(name) ?? []).filter((el) => !el.svg));
    return lists.length === 1 ? lists[0] : lists.flat().sort((a, b) => a.index - b.index);
  }

  first(name: string): El | undefined {
    return this.tags(name)[0];
  }

  byId(id: string): El | undefined {
    return this.idIndex.get(id)?.[0];
  }

  repeatedIds(): [string, El[]][] {
    return [...this.idIndex].filter(([, list]) => list.length > 1);
  }

  inside(el: El, ...names: string[]): El[] {
    const found = this.elements.slice(el.index + 1, el.end);
    return names.length ? found.filter((item) => names.includes(item.tag) && !item.svg) : found;
  }

  meta(name: string): string | undefined {
    return this.metas(name)[0]?.attrs.get("content")?.trim();
  }

  metas(name: string): El[] {
    return this.tags("meta").filter((el) => (el.attrs.get("name") ?? el.attrs.get("property") ?? "").trim().toLowerCase() === name);
  }

  links(rel: string): El[] {
    return this.tags("link").filter((el) => (el.attrs.get("rel") ?? "").toLowerCase().split(/\s+/).includes(rel));
  }

  /** The start tag exactly as the server sent it. */
  source(el: El, max = 180): string {
    return shorten(collapse(el.to ? this.html.slice(el.from, el.to) : `<${el.tag}>`), max);
  }

  get body(): El {
    return this.first("body") ?? this.root;
  }
}

function childrenOf(node: Tree.Element): Tree.ChildNode[] {
  if (node.nodeName !== "template") return node.childNodes;
  // A template is invisible, except when it holds the content of a web component that was drawn on the server.
  const isShadowRoot = node.attrs.some((attr) => attr.name === "shadowrootmode");
  return isShadowRoot ? (node as Tree.Template).content.childNodes : [];
}

export function closest(el: El, matches: (el: El) => boolean): El | null {
  for (let at: El | null = el; at; at = at.parent) if (matches(at)) return at;
  return null;
}

function hides(tag: string, attrs: Map<string, string>): boolean {
  return (
    attrs.has("hidden") ||
    (tag === "dialog" && !attrs.has("open")) ||
    (tag === "template" && !attrs.has("shadowrootmode")) ||
    /(^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attrs.get("style") ?? "")
  );
}

export const isHidden = (el: El) => el.hidden;
export const isAriaHidden = (el: El) => el.silent;

/** The words a visitor would read inside an element. Loops instead of calling itself, for very deep pages. */
export function textOf(el: El, { images = false, max = Infinity } = {}): string {
  const parts: string[] = [];
  const stack: (El | string)[] = [el];
  let length = 0;
  while (stack.length && length < max) {
    const item = stack.pop() as El | string;
    if (typeof item === "string") {
      length += item.length;
      parts.push(item);
      continue;
    }
    if (item !== el && SILENT.has(item.tag)) continue;
    if (images && item.tag === "img") parts.push(` ${item.attrs.get("alt") ?? ""} `);
    if (/^(br|p|div|li|td|th|h[1-6]|section|article|tr|dd|dt|option)$/.test(item.tag)) parts.push(" ");
    for (let i = item.children.length - 1; i >= 0; i--) stack.push(item.children[i]);
  }
  return collapse(parts.join(""));
}

/** Chinese, Japanese and Thai do not put spaces between words, so count about two characters as one word. */
export function countWords(text: string): number {
  const dense = text.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\u0e00-\u0e7f]/g)?.length ?? 0;
  const spaced = text.replace(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\u0e00-\u0e7f]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’.-]*/gu)?.length ?? 0;
  return spaced + Math.round(dense / 2);
}
