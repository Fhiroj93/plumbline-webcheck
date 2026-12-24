import { collapse, isAriaHidden, textOf, type El, type HtmlPage } from "./page";

/**
 * What a screen reader would call an element. A shorter version of the official rules, enough to
 * tell "has a name" from "has no name".
 */
export function accessibleName(page: HtmlPage, el: El): string {
  const labelled = (el.attrs.get("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => page.byId(id))
    .filter((item) => item !== undefined)
    .map((item) => textOf(item, { images: true }) || item.attrs.get("aria-label") || "")
    .join(" ");
  if (collapse(labelled)) return collapse(labelled);
  const label = collapse(el.attrs.get("aria-label") ?? "");
  if (label) return label;
  if (el.tag === "img" || el.tag === "area") return collapse(el.attrs.get("alt") ?? el.attrs.get("title") ?? "");

  const own = textOf(el, { images: true });
  if (own) return own;
  // Names can also come from parts inside: an SVG title, a labelled icon, or an image with a title.
  for (const item of page.inside(el)) {
    if (isAriaHidden(item)) continue;
    const inner = item.tag === "title" ? collapse(item.children.filter((child) => typeof child === "string").join(" ")) : collapse(item.attrs.get("aria-label") ?? item.attrs.get("title") ?? "");
    if (inner) return inner;
  }
  return collapse(el.attrs.get("title") ?? "");
}

/** True for things a script fills in later, where an empty element proves nothing. */
export function mayBeFilledLater(page: HtmlPage, el: El): boolean {
  return [el, ...page.inside(el)].some((item) => item.tag === "slot" || item.tag.includes("-") || [...item.attrs.keys()].some((name) => /^(x-text|x-html|v-text|v-html|:aria-label|ng-bind|data-bind|\[)/.test(name)));
}

const NOT_TYPED = new Set(["hidden", "submit", "button", "reset", "image"]);

export function isField(el: El): boolean {
  if (el.tag === "select" || el.tag === "textarea") return true;
  return el.tag === "input" && !NOT_TYPED.has((el.attrs.get("type") ?? "text").toLowerCase());
}

/** Finds how a form field is named, if it is. */
export function fieldLabel(page: HtmlPage, el: El, labelsFor: Map<string, El>): { kind: "label" | "aria" | "title" | "placeholder" | "none"; text: string } {
  if (el.attrs.has("aria-label") || el.attrs.has("aria-labelledby")) {
    const text = accessibleName(page, el);
    if (text) return { kind: "aria", text };
  }
  const id = el.attrs.get("id");
  const target = id ? labelsFor.get(id) : undefined;
  if (target && textOf(target, { images: true })) return { kind: "label", text: textOf(target, { images: true }) };
  for (let at = el.parent; at; at = at.parent) {
    if (at.tag === "label" && textOf(at, { images: true })) return { kind: "label", text: textOf(at, { images: true }) };
  }
  const title = collapse(el.attrs.get("title") ?? "");
  if (title) return { kind: "title", text: title };
  const placeholder = collapse(el.attrs.get("placeholder") ?? "");
  return placeholder ? { kind: "placeholder", text: placeholder } : { kind: "none", text: "" };
}

export function labelIndex(page: HtmlPage): Map<string, El> {
  const index = new Map<string, El>();
  for (const label of page.tags("label")) {
    const target = label.attrs.get("for");
    if (target && !index.has(target)) index.set(target, label);
  }
  return index;
}
