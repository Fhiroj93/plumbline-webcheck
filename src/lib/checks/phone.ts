import { inlineStyle, selectorMatcher, type CssRule } from "@/lib/html/css";
import { fieldLabel, isField, labelIndex } from "@/lib/html/names";
import { closest, countWords, isAriaHidden, isHidden, textOf, type El } from "@/lib/html/page";
import type { Facts } from "@/lib/survey/facts";
import type { Evidence } from "@/lib/survey/types";
import { attribute, is, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";

const pixels = (value: string | undefined) => (/^[\d.]+px$/i.test(value?.trim() ?? "") ? parseFloat(value ?? "") : null);
const usable = (el: El) => !isHidden(el) && !isAriaHidden(el);
const classNames = (el: El) => el.attrs.get("class")?.trim();

/** Boxes that usually hold the whole page. A fixed width on anything else is often harmless. */
const PAGE_BOX = /^(html|body|(?:body\s*>\s*|body\s+)?(?:div|main|table)?[#.](?:page|wrapper|wrap|container|main|content|site|layout|outer|root|master)(?:-?(?:wrap(?:per)?|container|page|content))?)$/i;

function wideBoxes(facts: Facts): CssRule[] {
  const applies = selectorMatcher(facts.page);
  const rules = facts.styles.flatMap((sheet) => sheet.rules);
  const bendsLater = new Set(rules.filter((rule) => rule.conditions.length && rule.declarations.some((item) => /^(min-|max-)?width$/.test(item.property))).flatMap((rule) => rule.selector.split(",").map((part) => part.trim())));
  return rules.filter((rule) => {
    if (rule.conditions.length || !applies(rule.selector)) return false;
    const parts = rule.selector.split(",").map((part) => part.trim());
    if (!parts.some((part) => PAGE_BOX.test(part)) || parts.some((part) => bendsLater.has(part))) return false;
    const style = new Map(rule.declarations.map((item) => [item.property, item.value.replace(/\s*!important/i, "")]));
    const width = pixels(style.get("width")) ?? 0;
    return (pixels(style.get("min-width")) ?? 0) >= 600 || (width >= 600 && !/%|vw|min\(/.test(style.get("max-width") ?? ""));
  });
}

type FieldKind = "email" | "tel" | "url";
const FIELD_HINTS: [FieldKind, RegExp][] = [
  ["email", /\be-?mail\b|^email|email$|_email|email_/i],
  ["tel", /\b(phone|telephone|mobile|whatsapp)\b|phone$|^phone|^tel$|mobile_?(no|number)/i],
  ["url", /^(website|url|site_?url|homepage|web_?site)$/i],
];

function expectedKind(facts: Facts, el: El, labels: Map<string, El>): FieldKind | null {
  const names = [el.attrs.get("name"), el.attrs.get("id"), fieldLabel(facts.page, el, labels).text].filter((value) => value !== undefined);
  // "Email or phone" and "Search by phone" need the normal keyboard.
  if (names.some((name) => /search|query|\bor\b|user ?name|subject|message/i.test(name))) return null;
  return FIELD_HINTS.find(([, pattern]) => names.some((name) => pattern.test(name)))?.[0] ?? null;
}

const PHONE_NUMBER = /\+\d{1,3}[\s().-]{0,2}\d(?:[\s().-]{0,2}\d){7,11}(?!\d)/;

export const phoneChecks: Check[] = [
  {
    id: "viewport",
    area: "phone",
    severity: "high",
    passes: "The page fits itself to the screen",
    why: "Without this line, phones pretend to be a desktop screen and shrink the page until nobody can read it.",
    run({ page }) {
      if (page.links("alternate").some((el) => /max-width|handheld/.test(el.attrs.get("media") ?? ""))) return pass("There is a separate version for phones, which we did not open.");
      const tags = page.metas("viewport");
      const content = tags.map((el) => el.attrs.get("content") ?? "").join(",").toLowerCase();
      const snippet = { language: "html" as const, code: '<meta name="viewport" content="width=device-width, initial-scale=1">' };
      if (!content.trim()) return problem({ title: "The page does not adapt to phone screens", evidence: [{ text: "There is no <meta name=\"viewport\"> in the page." }], fix: "Add this line inside <head>. If the layout was made for wide screens only, it needs some CSS as well.", snippet, pin: "head" });
      const fixed = content.match(/(?:^|[,;\s])width\s*=\s*(\d+)/)?.[1];
      if (fixed) return problem({ title: `Phones show the page as if they were ${fixed} pixels wide`, evidence: tagEvidence(page, tags), fix: "Use the width of the device instead of a number.", snippet, pin: "head" });
      return pass();
    },
  },
  {
    id: "fixed-width",
    area: "phone",
    severity: "medium",
    passes: "No box is wider than a phone",
    why: "When a box is wider than the screen, people have to push the page sideways to read every line.",
    run(facts) {
      const boxes = wideBoxes(facts);
      const inline = facts.page.elements.filter((el) => {
        if (!usable(el) || closest(el, (item) => ["pre", "svg"].includes(item.tag))) return false;
        // Galleries that remember their first width resize themselves with a script.
        if (el.attrs.has("data-original-width")) return false;
        if (el.tag === "table") return /^\d{3,}$/.test(el.attrs.get("width") ?? "") && Number(el.attrs.get("width")) >= 500;
        const style = inlineStyle(el.attrs.get("style"));
        const width = Math.max(pixels(style.get("min-width")) ?? 0, style.has("max-width") ? 0 : (pixels(style.get("width")) ?? 0));
        return width >= 600 && !["img", "video", "iframe", "canvas"].includes(el.tag) && style.get("position") !== "absolute";
      });
      if (!boxes.length && !inline.length) return facts.allStylesRead || facts.styles.length ? pass() : skip("We could not read the style sheets.");
      const evidence: Evidence[] = [
        ...boxes.slice(0, 3).map((rule) => ({ text: `${rule.selector} { ${rule.declarations.filter((item) => /width$/.test(item.property)).map((item) => `${item.property}: ${item.value}`).join("; ")} }`, code: true, note: rule.source })),
        ...tagEvidence(facts.page, inline.slice(0, 3)),
      ];
      return problem({
        title: `${count(boxes.length + inline.length, "box", "boxes")} ${is(boxes.length + inline.length)} wider than a phone screen`,
        evidence: evidence.slice(0, 5),
        count: boxes.length + inline.length,
        fix: "Replace the fixed width with a limit, so the box can shrink.",
        snippet: { language: "css", code: `${boxes[0]?.selector ?? ".wrapper"} {\n  width: 100%;\n  max-width: 60rem;\n  margin-inline: auto;\n}` },
        doubt: "Another rule may already change this on small screens.",
        at: inline[0] ?? facts.page.first("body"),
      });
    },
  },
  {
    id: "layout-rules",
    area: "phone",
    severity: "medium",
    passes: "Browsers use modern layout rules",
    why: "Without a doctype, browsers copy the layout mistakes of the 1990s, and sizes behave differently from what tutorials say.",
    run({ page }) {
      if (page.tags("frameset").length) return problem({ title: "The page is built from old frames", severity: "high", evidence: tagEvidence(page, page.tags("frameset")), fix: "Frames do not work well on phones and hide the content from search engines. Put the content on normal pages.", at: page.tags("frameset")[0] });
      if (!page.quirks) return pass();
      return problem({
        title: "The page runs in the browser's old-page mode",
        evidence: [{ text: page.html.trimStart().slice(0, 80), code: true, line: 1, note: "The first line should be the doctype" }],
        fix: "Make this the very first line of the page. Check the layout afterwards, because some sizes may change a little.",
        snippet: { language: "html", code: "<!doctype html>" },
        pin: "head",
      });
    },
  },
  {
    id: "old-plugins",
    area: "phone",
    severity: "high",
    passes: "Nothing needs an old plugin",
    why: "Flash, Java applets and similar plugins were removed from all browsers. Visitors see an empty box.",
    run({ page }) {
      const old = page.tags("applet", "embed", "object").filter((el) => el.tag === "applet" || /shockwave-flash|java-applet|silverlight/i.test(el.attrs.get("type") ?? "") || /\.swf(\?|$)/i.test(el.attrs.get("src") ?? el.attrs.get("data") ?? "") || /^clsid:/i.test(el.attrs.get("classid") ?? ""));
      if (!old.length) return pass();
      return problem({ title: `${count(old.length, "part")} of the page ${old.length === 1 ? "needs" : "need"} a plugin that no longer exists`, evidence: tagEvidence(page, old), count: old.length, fix: "Replace it with normal HTML, an image or a <video>.", at: old[0] });
    },
  },
  {
    id: "keyboard-types",
    area: "phone",
    severity: "low",
    passes: "Fields open the right keyboard",
    why: "With the right type, phones show the @ key for an email address and big digits for a phone number.",
    run(facts) {
      const labels = labelIndex(facts.page);
      const wrong = facts.page.tags("input").flatMap((el) => {
        if (!usable(el) || !isField(el) || el.attrs.has("inputmode") || (el.attrs.get("type") ?? "text").toLowerCase() !== "text") return [];
        const kind = expectedKind(facts, el, labels);
        return kind ? [{ el, kind }] : [];
      });
      if (!wrong.length) return pass();
      const { el, kind } = wrong[0];
      const name = el.attrs.get("name") ?? kind;
      return problem({
        title: `${count(wrong.length, "field")} ${wrong.length === 1 ? "opens" : "open"} the wrong keyboard on a phone`,
        evidence: tagEvidence(facts.page, wrong.map((item) => item.el), (item) => `Use type="${wrong.find((entry) => entry.el === item)?.kind}"`),
        count: wrong.length,
        fix: "Set the type of the field.",
        snippet: { language: "html", code: `<input type="${kind}" name="${attribute(name)}" autocomplete="${kind}">` },
        at: el,
      });
    },
  },
  {
    id: "autofill",
    area: "phone",
    severity: "low",
    passes: "Phones can fill in forms",
    why: "With autocomplete, one tap fills in a name, an address or a password. That saves a lot of typing on a small screen.",
    run(facts) {
      const labels = labelIndex(facts.page);
      const personal = facts.page.tags("input").filter((el) => {
        if (!usable(el) || !isField(el)) return false;
        const type = (el.attrs.get("type") ?? "text").toLowerCase();
        return ["email", "tel", "password"].includes(type) || (type === "text" && expectedKind(facts, el, labels) !== null) || /^(first|last|full)?_?name$|^(address|city|zip|postcode|pincode)$/i.test(el.attrs.get("name") ?? "");
      });
      const missing = personal.filter((el) => !el.attrs.has("autocomplete") && !el.parent?.attrs.has("autocomplete"));
      // One field alone is usually a newsletter box, where it hardly matters.
      if (personal.length < 2 || !missing.length) return pass();
      return problem({
        title: `${count(missing.length, "personal field")} cannot be filled in with one tap`,
        evidence: tagEvidence(facts.page, missing),
        count: missing.length,
        fix: "Tell the browser what each field is for.",
        snippet: { language: "html", code: '<input name="name" autocomplete="name">\n<input type="email" name="email" autocomplete="email">\n<input type="password" name="password" autocomplete="current-password">' },
        at: missing[0],
      });
    },
  },
  {
    id: "field-zoom",
    area: "phone",
    severity: "low",
    passes: "Tapping a field does not zoom the page",
    why: "iPhones zoom in when someone taps a field with text smaller than 16 pixels, and they do not zoom back out.",
    run(facts) {
      if (!facts.page.elements.some((el) => isField(el) && usable(el) && !["checkbox", "radio", "range", "color", "file"].includes(el.attrs.get("type") ?? ""))) return pass("There are no text fields.");
      const applies = selectorMatcher(facts.page);
      const small = facts.styles.flatMap((sheet) => sheet.rules).filter((rule) => {
        if (rule.conditions.length || !rule.selector.split(",").some((part) => /(^|\s)(input|textarea|select)(\[type=["']?(text|email|search|tel|password|url)["']?\])?$/i.test(part.trim()) && applies(part))) return false;
        const size = pixels(rule.declarations.find((item) => item.property === "font-size")?.value.replace(/\s*!important/i, ""));
        return size !== null && size < 16;
      });
      if (!small.length) return pass();
      return problem({
        title: "iPhones will zoom in when someone taps a field",
        evidence: small.slice(0, 4).map((rule) => ({ text: `${rule.selector} { font-size: ${rule.declarations.find((item) => item.property === "font-size")?.value} }`.slice(0, 200), code: true, note: rule.source })),
        fix: "Use at least 16 pixels for text in fields.",
        snippet: { language: "css", code: "input, select, textarea {\n  font-size: 1rem;\n}" },
        doubt: "Another rule may set a larger size.",
        at: facts.page.elements.find((el) => isField(el) && usable(el)),
      });
    },
  },
  {
    id: "small-text",
    area: "phone",
    severity: "low",
    passes: "Text is large enough to read",
    why: "Text below 12 pixels is hard to read at arm's length, even with good eyes.",
    run(facts) {
      const applies = selectorMatcher(facts.page);
      const rules = facts.styles.flatMap((sheet) => sheet.rules).filter((rule) => !rule.conditions.length && rule.selector.split(",").some((part) => /^(html|body|p|main|article|li|td|body p)$/i.test(part.trim())) && applies(rule.selector) && (pixels(rule.declarations.find((item) => item.property === "font-size")?.value) ?? 99) < 12);
      const inline = facts.page.elements.filter((el) => usable(el) && ((pixels(inlineStyle(el.attrs.get("style")).get("font-size")) ?? 99) < 11 || (el.tag === "font" && ["1", "-2", "-3"].includes(el.attrs.get("size") ?? ""))) && countWords(textOf(el)) >= 4);
      if (!rules.length && !inline.length) return pass();
      return problem({
        title: "Some text is very small",
        evidence: [...rules.slice(0, 2).map((rule) => ({ text: `${rule.selector} { font-size: ${rule.declarations.find((item) => item.property === "font-size")?.value} }`, code: true, note: rule.source })), ...tagEvidence(facts.page, inline.slice(0, 3))],
        count: rules.length + inline.length,
        fix: "Use 16 pixels for normal text and at least 12 for small print.",
        doubt: rules.length && !inline.length ? "Another rule may set a larger size." : undefined,
        at: inline[0],
      });
    },
  },
  {
    id: "tap-size",
    area: "phone",
    severity: "low",
    passes: "Nothing is too small to tap",
    why: "A fingertip needs about 44 pixels. Below 24, people hit the wrong thing.",
    run({ page }) {
      const tiny = page.tags("a", "button").filter((el) => {
        if (!usable(el) || textOf(el)) return false;
        const style = inlineStyle(el.attrs.get("style"));
        const own = Math.max(pixels(style.get("width")) ?? 0, pixels(style.get("height")) ?? 0);
        if (own) return own < 24 && !style.has("padding");
        // A class name usually brings padding with it, and we cannot see how much.
        if (classNames(el)) return false;
        const image = page.inside(el, "img")[0];
        const [width, height] = [Number(image?.attrs.get("width")), Number(image?.attrs.get("height"))];
        return width > 2 && height > 2 && width < 22 && height < 22;
      });
      if (!tiny.length) return pass("Only sizes written into the tags can be seen.");
      return problem({
        title: `${count(tiny.length, "link or button", "links and buttons")} ${is(tiny.length)} smaller than a fingertip`,
        evidence: tagEvidence(page, tiny),
        count: tiny.length,
        fix: "Add padding until the area to tap is at least 44 by 44 pixels. The icon itself can stay small.",
        doubt: "Your CSS may already add space around them.",
        at: tiny[0],
      });
    },
  },
  {
    id: "phone-numbers",
    area: "phone",
    severity: "low",
    passes: "Phone numbers can be tapped",
    why: "On a phone, a linked number starts the call. Otherwise people have to remember it while they switch apps.",
    run({ page }) {
      const linked = new Set(page.tags("a").map((el) => el.attrs.get("href") ?? "").filter((href) => /^(tel|https:\/\/(wa\.me|api\.whatsapp))/i.test(href)).map((href) => href.replace(/\D/g, "")));
      const found = page.elements.flatMap((el) => {
        if (el.svg || ["script", "style", "code", "pre", "title", "textarea", "option", "template", "noscript"].includes(el.tag) || !usable(el) || closest(el, (item) => ["a", "button", "code", "pre"].includes(item.tag))) return [];
        const number = el.children.map((child) => (typeof child === "string" ? child.match(PHONE_NUMBER)?.[0] : undefined)).find(Boolean);
        return number && ![...linked].some((digits) => digits.endsWith(number.replace(/\D/g, "").slice(-9))) ? [{ el, number: number.trim() }] : [];
      });
      if (!found.length) return pass();
      return problem({
        title: `${count(found.length, "phone number")} cannot be tapped`,
        severity: "low",
        evidence: found.slice(0, 4).map((item) => ({ text: item.number, line: item.el.line })),
        count: found.length,
        fix: "Turn the number into a link.",
        snippet: { language: "html", code: `<a href="tel:+${found[0].number.replace(/\D/g, "")}">${attribute(found[0].number)}</a>` },
        at: found[0].el,
      });
    },
  },
  {
    id: "home-screen-icon",
    area: "phone",
    severity: "note",
    passes: "There is an icon for the home screen",
    why: "People who save your site to their phone's home screen see this icon.",
    run({ page }) {
      if (page.links("apple-touch-icon").length || page.links("apple-touch-icon-precomposed").length || page.links("manifest").length) return pass();
      return problem({
        title: "There is no icon for the home screen",
        evidence: [{ text: "No apple-touch-icon and no web app manifest." }],
        fix: "Optional. Add a square PNG of 180 by 180 pixels.",
        snippet: { language: "html", code: '<link rel="apple-touch-icon" href="/apple-touch-icon.png">' },
        pin: "head",
      });
    },
  },
];

