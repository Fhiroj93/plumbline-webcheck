import { inlineStyle } from "@/lib/html/css";
import { accessibleName } from "@/lib/html/names";
import { closest, collapse, countWords, isHidden, shorten, textOf, type El, type HtmlPage } from "@/lib/html/page";
import type { GridItem } from "./types";

/** Small questions about one element, which outline.ts asks while it walks through the page. */

export const SKIP = new Set(["script", "style", "noscript", "noframes", "link", "meta", "head", "title", "source", "track", "param", "br", "wbr", "template", "map", "colgroup", "option", "datalist"]);
export const HEADING = /^h[1-6]$/;

const classes = (el: El) => (el.attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
export const role = (el: El) => (el.attrs.get("role") ?? "").toLowerCase();
export const childElements = (el: El) => el.children.filter((child): child is El => typeof child !== "string");
const number = (value: string | undefined) => (/^\d+(\.\d+)?(px)?$/.test(value?.trim() ?? "") ? parseFloat(value ?? "") : null);

const FOR_SCREEN_READERS = /^(sr-only|visually-?hidden|screen-reader(-text|-only)?|u-(visually-)?hidden|a11y-hidden|assistive-text|is-visually-hidden)$/i;
const NOT_ON_DESKTOP = /^((md|lg|xl|2xl):hidden|d-(md|lg|xl|xxl)-none|(hidden|hide)-(md|lg|desktop)|mobile-only|only-mobile)$/;
const SHOWN_AGAIN = /^((sm|md|lg|xl|2xl):|d-(sm|md|lg|xl|xxl)-)(block|flex|grid|inline|table|contents)/;

/**
 * Parts nobody sees on a large screen: hidden in the HTML, meant for screen readers, or the phone
 * copy of a menu. Only common class names are known, so this is for the drawing and never for a check.
 */
export function isOutOfSight(el: El): boolean {
  if (el.attrs.has("hidden") || (el.tag === "dialog" && !el.attrs.has("open"))) return true;
  if (/(^|;)\s*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(el.attrs.get("style") ?? "")) return true;
  const names = classes(el);
  if (names.some((name) => FOR_SCREEN_READERS.test(name) || NOT_ON_DESKTOP.test(name))) return true;
  if (names.some((name) => name === "hidden" || name === "d-none") && !names.some((name) => SHOWN_AGAIN.test(name))) return true;
  // Closed menus and text that repeats itself for an animation are hidden from screen readers. Artwork is too, but has no words.
  return el.attrs.get("aria-hidden") === "true" && countWords(textOf(el)) > 0;
}

export function ratioOf(el: El): { ratio: number | null; size: string } {
  const style = inlineStyle(el.attrs.get("style"));
  const width = number(el.attrs.get("width")) ?? number(style.get("width"));
  const height = number(el.attrs.get("height")) ?? number(style.get("height"));
  if (width && height && width > 2 && height > 2) return { ratio: width / height, size: `${Math.round(width)} × ${Math.round(height)}` };
  const box = el.attrs.get("viewbox")?.split(/[\s,]+/).map(Number);
  return box?.length === 4 && box[2] > 0 && box[3] > 0 ? { ratio: box[2] / box[3], size: "" } : { ratio: null, size: "" };
}

export function isTiny(el: El): boolean {
  const [width, height] = [number(el.attrs.get("width")), number(el.attrs.get("height"))];
  return (width !== null && width < 40) || (height !== null && height < 12) || (width !== null && height !== null && height < 40 && width < 60);
}

export function isPicture(el: El): boolean {
  if (el.tag === "img") return !isTiny(el);
  // Small drawings are icons. Only an SVG that takes real room counts as a picture.
  return el.tag === "svg" && (number(el.attrs.get("width")) ?? 0) >= 120;
}

export const looksLikeButton = (el: El) =>
  (el.tag === "button" || role(el) === "button" || (el.tag === "a" && /(^|[\s_-])(btn|button|cta)([\s_-]|$)/i.test(el.attrs.get("class") ?? ""))) && !el.attrs.has("aria-expanded");

/** Lengths of the words, so a paragraph is drawn with its own rhythm. Text without spaces is cut into pieces. */
export function wordLengths(text: string, max: number): number[] {
  const lengths: number[] = [];
  for (const word of collapse(text).split(/ |(?<=[、。，！？])/)) {
    for (let left = [...word].length; left > 0; left -= 24) lengths.push(Math.min(24, left));
    if (lengths.length >= max) break;
  }
  return lengths.slice(0, max);
}

export function isCentered(el: El): boolean {
  return Boolean(
    closest(
      el,
      (item) =>
        item.tag === "center" ||
        classes(item).some((name) => /^(text-center|has-text-align-center|aligncenter|text-align-center)$/.test(name)) ||
        inlineStyle(item.attrs.get("style")).get("text-align") === "center" ||
        item.attrs.get("align") === "center",
    ),
  );
}

/** The class names say how many columns a grid has. When they do not, we go by what is in it. */
export function columnsOf(page: HtmlPage, el: El, items: El[]): number {
  const own = classes(el);
  const named = own.map((name) => Number(/^(?:(?:sm|md|lg|xl|2xl):)?(?:grid-cols|columns|cols|row-cols(?:-\w+)?)-(\d+)$/.exec(name)?.[1] ?? 0)).filter((value) => value > 0 && value <= 12);
  if (named.length && Math.max(...named) > 1) return Math.min(6, Math.max(...named));
  const span = classes(items[0]).map((name) => Number(/^col-(?:xs|sm|md|lg|xl)-(\d+)$/.exec(name)?.[1] ?? 0)).filter(Boolean);
  if (span.length) return Math.min(6, Math.max(1, Math.round(12 / Math.min(...span))));

  const pictures = items.filter((item) => page.inside(item).some(isPicture)).length;
  const words = items.reduce((sum, item) => sum + countWords(textOf(item)), 0) / items.length;
  const isRow = own.some((name) => /grid|row|column|tiles|cards|(^|-)flex$|is-layout-flex/i.test(name)) && !own.some((name) => /flex-col|stack|vertical/.test(name));
  // Logos without a word stand close together. Text without pictures or a row is a list of articles.
  if (words < 1 && pictures) return Math.min(6, items.length);
  if (!isRow && (pictures < items.length / 2 || own.some((name) => /flex-col/.test(name)))) return 1;
  if (items.length <= 4) return items.length;
  return items.length % 4 === 0 ? 4 : items.length % 3 === 0 ? 3 : items.length === 5 ? 5 : 4;
}

/** Parts that page builders mark as a section of their own. */
export const isSection = (el: El) => ["section", "article", "main", "aside"].includes(el.tag) || classes(el).some((name) => name === "alignfull" || /(^|[-_])section$/i.test(name));

/** What an item is made of. Cards of one kind have the same, sections of a page do not. */
function makeup(page: HtmlPage, el: El): string {
  const inside = page.inside(el);
  return `${inside.find((item) => HEADING.test(item.tag))?.tag ?? "-"} ${inside.some(isPicture)}`;
}

function shareOfMostCommon(values: string[]): number {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Math.max(...counts.values()) / values.length;
}

/** Neighbours built the same way, each with a picture or a heading, are cards, products or articles. */
export function repeatedItems(page: HtmlPage, el: El): El[] | null {
  if (["tr", "tbody", "table", "body"].includes(el.tag)) return null;
  const children = childElements(el).filter((child) => !SKIP.has(child.tag) && !isHidden(child));
  if (children.length < 2 || children.length > 80) return null;
  const shape = (child: El) => `${child.tag} ${classes(child)[0] ?? ""}`;
  const same = children.filter((child) => shape(child) === shape(children[0]));
  if (same.length < 2 || same.length < children.length * 0.7 || HEADING.test(same[0].tag) || ["p", "section"].includes(same[0].tag)) return null;
  const rich = same.filter((child) => page.inside(child).some((item) => HEADING.test(item.tag) || isPicture(item)));
  if (rich.length < Math.max(2, same.length * 0.6)) return null;

  // Boxes with an h1 or h2 are usually the sections of a page. Articles and list items are cards all the same.
  const isCard = ["li", "article", "a"].includes(same[0].tag);
  const title = page.inside(same[0], "h1", "h2", "h3", "h4", "h5", "h6")[0]?.tag ?? "";
  if (/^h[12]$/.test(title) && !isCard) return null;
  if (!isCard && same.length > 2 && shareOfMostCommon(same.map((child) => makeup(page, child))) < 0.6) return null;
  if (same.filter((child) => classes(child).includes("alignfull")).length > 1) return null;
  // Large parts with their own structure are sections as well.
  const words = same.reduce((sum, child) => sum + countWords(textOf(child)), 0) / same.length;
  const headings = same.reduce((sum, child) => sum + page.inside(child, "h1", "h2", "h3", "h4").length, 0) / same.length;
  return words > 90 || headings > 2.5 ? null : same;
}

export function gridItem(page: HtmlPage, el: El): GridItem {
  const inside = page.inside(el);
  const picture = inside.find(isPicture);
  const heading = inside.find((item) => HEADING.test(item.tag));
  const headingWords = heading ? countWords(textOf(heading)) : 0;
  return {
    ...(picture ? { ratio: ratioOf(picture).ratio } : {}),
    heading: heading ? shorten(textOf(heading, { images: true }), 60) : "",
    words: Math.max(0, Math.min(60, countWords(textOf(el)) - headingWords)),
  };
}

/** Some sites send a heading twice, one for large and one for small screens. It is said once. */
export function once(text: string): string {
  const half = Math.floor(text.length / 2);
  const [a, b] = [text.slice(0, half).trim(), text.slice(text.length - half).trim()];
  return a.length > 5 && a === b ? a : text;
}

/** The words in the top row of a menu. Links inside its fold-out panels are left out. */
export function navLabels(page: HtmlPage, el: El): string[] {
  const opensPanel = (item: El) => item.tag === "button" && ["aria-expanded", "aria-haspopup", "aria-controls"].some((name) => item.attrs.has(name));
  const isEntry = (item: El) => !item.svg && ((item.tag === "a" && item.attrs.has("href")) || opensPanel(item));
  const holdsEntry = (item: El) => isEntry(item) || page.inside(item).some(isEntry);
  const depth = (item: El) => {
    let steps = 0;
    for (let at = item.parent; at && at !== el; at = at.parent) steps++;
    return steps;
  };
  // The bar itself often holds a logo, the menu and two buttons. The menu is the row whose parts are links or list items.
  const rowsOf = (isPart: (child: El) => boolean) => [el, ...page.inside(el)].filter((item) => !item.svg && childElements(item).filter((child) => isPart(child) && holdsEntry(child)).length >= 3).sort((a, b) => depth(a) - depth(b) || a.index - b.index);
  const row = rowsOf((child) => child.tag === "li" || isEntry(child))[0] ?? rowsOf(() => true)[0];
  const entries = row ? childElements(row).map((child) => (isEntry(child) ? child : page.inside(child).find((item) => isEntry(item) && textOf(item)))) : page.inside(el).filter(isEntry);
  const labels = entries.filter((item): item is El => item !== undefined && !isHidden(item)).map((item) => textOf(item));
  return [...new Set(labels)].filter((text) => text && text.length <= 24 && !/^(skip to|jump to)|\blogo\b/i.test(text));
}

/** The name in the corner of the page: the logo's own name, or else the address. */
export function brandOf(page: HtmlPage, el: El, host: string): string {
  const leadsHome = (item: El) => item.tag === "a" && !item.svg && URL.parse(item.attrs.get("href") ?? "/none", `https://${host}`)?.href.replace(/^https?:\/\/(www\.)?/, "") === `${host.replace(/^www\./, "")}/`;
  const logo = page.inside(el).find(leadsHome) ?? page.inside(el).find(isPicture);
  const name = logo ? collapse(accessibleName(page, logo).replace(/\b(logotype|logo|home ?page|home|go to( the)?|link to|back to|page|desktop|mobile)\b/gi, " ").replace(/^[\s|,:·-]+|[\s|,:·-]+$/g, "")) : "";
  if (name.length >= 2 && name.length <= 22 && !/@|^by /.test(name)) return name;
  const site = page.meta("og:site_name") ?? "";
  return site.length >= 2 && site.length <= 22 ? site : host.replace(/^www\./, "");
}
