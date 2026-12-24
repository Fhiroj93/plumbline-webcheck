import { contrast, parseColor } from "@/lib/html/color";
import { inlineStyle } from "@/lib/html/css";
import { guessLanguage } from "@/lib/html/language";
import { accessibleName, fieldLabel, isField, labelIndex, mayBeFilledLater } from "@/lib/html/names";
import { closest, isAriaHidden, isHidden, shorten, textOf, type El, type HtmlPage } from "@/lib/html/page";
import { isEmptyShell, visibleText } from "@/lib/survey/facts";
import { attribute, has, is, NOT_IN_SHELL, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";

const usable = (el: El) => !isHidden(el) && !isAriaHidden(el);
const role = (el: El) => (el.attrs.get("role") ?? "").trim().toLowerCase();

/** One-pixel images count visits. Nobody sees them, so they need no description. */
const isTracker = (el: El) => ["0", "1"].includes(el.attrs.get("width") ?? "") || ["0", "1"].includes(el.attrs.get("height") ?? "");

/** The picture is all there is in a link or button. Then that link has no name, which is reported once, there. */
function isTheOnlyName(page: HtmlPage, el: El): boolean {
  const owner = closest(el, (item) => (item.tag === "a" && item.attrs.has("href")) || item.tag === "button");
  return owner !== null && !accessibleName(page, owner);
}

function imagesWithoutAlt(page: HtmlPage): El[] {
  return page.tags("img").filter((el) => {
    if (el.attrs.has("alt") || !usable(el) || isTracker(el)) return false;
    if (["presentation", "none"].includes(role(el))) return false;
    return !accessibleName(page, el);
  });
}

const FILE_AS_ALT = /^(image|img|picture|photo|graphic|icon|untitled|placeholder|dsc|screenshot)?[\s_-]*\d*$|\.(jpe?g|png|gif|webp|svg|avif)$/i;

function headingLevels(page: HtmlPage): El[] {
  return page.tags("h1", "h2", "h3", "h4", "h5", "h6").filter((el) => usable(el) && textOf(el, { images: true }));
}

export const accessChecks: Check[] = [
  {
    id: "image-text",
    area: "access",
    severity: "medium",
    passes: "Images have a description",
    why: "People who cannot see an image hear its alt text instead. Google Images reads it too.",
    run({ page }) {
      const images = page.tags("img").filter((el) => !isTracker(el));
      const nameless = imagesWithoutAlt(page);
      const missing = nameless.filter((el) => !isTheOnlyName(page, el));
      if (!images.length) return pass("There are no images.");
      if (!nameless.length) return pass(count(images.length, "image"));
      if (!missing.length) return skip("The only images without a description are inside links or buttons. They are counted there.");
      const first = missing[0];
      const src = first.attrs.get("src") ?? first.attrs.get("data-src") ?? "/photo.jpg";
      return problem({
        title: `${count(missing.length, "image")} ${has(missing.length)} no description`,
        severity: missing.length >= 5 && missing.length > images.length / 2 ? "high" : "medium",
        evidence: tagEvidence(page, missing),
        count: missing.length,
        fix: "Say in a few words what each picture shows. If a picture is only decoration, write alt=\"\" so screen readers skip it.",
        snippet: { language: "html", code: `<img src="${attribute(shorten(src, 90))}" alt="[What the picture shows]">` },
        at: first,
      });
    },
  },
  {
    id: "image-text-quality",
    area: "access",
    severity: "low",
    passes: "Image descriptions are real words",
    why: "Hearing \"IMG underscore 2034 dot jpg\" does not help anyone.",
    run({ page }) {
      const poor = page.tags("img").filter((el) => {
        const alt = (el.attrs.get("alt") ?? "").trim();
        return alt && usable(el) && !isTracker(el) && FILE_AS_ALT.test(alt);
      });
      if (!poor.length) return pass();
      return problem({
        title: `${count(poor.length, "image description")} ${is(poor.length)} only a file name or a filler word`,
        evidence: tagEvidence(page, poor, (el) => `alt="${el.attrs.get("alt")}"`),
        count: poor.length,
        fix: "Describe what the picture shows, or use alt=\"\" if it is decoration.",
        at: poor[0],
      });
    },
  },
  {
    id: "field-labels",
    area: "access",
    severity: "high",
    passes: "Form fields have labels",
    why: "Without a label, a screen reader only says \"edit text\". A visible label also stays in view after people start typing.",
    run({ page }) {
      const fields = page.elements.filter((el) => !el.svg && isField(el) && usable(el));
      if (!fields.length) return pass("There are no form fields.");
      const labels = labelIndex(page);
      const named = fields.map((el) => ({ el, label: fieldLabel(page, el, labels) }));
      const none = named.filter((item) => item.label.kind === "none" && !mayBeFilledLater(page, item.el)).map((item) => item.el);
      const hintOnly = named.filter((item) => item.label.kind === "placeholder");
      if (!none.length && !hintOnly.length) return pass(count(fields.length, "field"));
      const bad = none.length ? none : hintOnly.map((item) => item.el);
      const id = bad[0].attrs.get("id") ?? bad[0].attrs.get("name") ?? "email";
      const isSearchOnly = none.length === 1 && /^(q|s|search|query|keywords?)$/i.test(none[0].attrs.get("name") ?? none[0].attrs.get("type") ?? "");
      return problem({
        title: none.length ? `${count(none.length, "form field")} ${has(none.length)} no label` : `${count(bad.length, "form field")} ${has(bad.length)} only a hint inside the box`,
        severity: none.length > 2 || (none.length === fields.length && !isSearchOnly) ? "high" : "medium",
        evidence: tagEvidence(page, bad),
        count: bad.length,
        fix: none.length ? "Give every field a label and connect the two with for and id." : "A placeholder disappears as soon as someone types. Add a label. If the design has no room for one, use aria-label.",
        snippet: { language: "html", code: `<label for="${attribute(id)}">${attribute(hintOnly[0]?.label.text ?? "[What to type here]")}</label>\n<input id="${attribute(id)}" name="${attribute(bad[0].attrs.get("name") ?? id)}">` },
        at: bad[0],
      });
    },
  },
  {
    id: "button-names",
    area: "access",
    severity: "high",
    passes: "Buttons have names",
    why: "A button that shows only an icon is announced as \"button\", so nobody knows what it does.",
    run({ page }) {
      const buttons = page.elements.filter((el) => !el.svg && usable(el) && (el.tag === "button" || role(el) === "button" || (el.tag === "input" && ["submit", "button", "reset", "image"].includes(el.attrs.get("type") ?? ""))));
      const nameless = buttons.filter((el) => {
        if (el.tag === "input") {
          const type = el.attrs.get("type");
          // Browsers write "Submit" or "Reset" themselves when no value is given.
          if (type === "submit" || type === "reset") return el.attrs.get("value")?.trim() === "" && !accessibleName(page, el);
          return type === "image" ? !el.attrs.get("alt")?.trim() && !accessibleName(page, el) : !el.attrs.get("value")?.trim() && !accessibleName(page, el);
        }
        return !accessibleName(page, el) && !mayBeFilledLater(page, el);
      });
      if (!nameless.length) return pass(buttons.length ? count(buttons.length, "button") : "There are no buttons.");
      return problem({
        title: `${count(nameless.length, "button")} ${has(nameless.length)} no name`,
        severity: nameless.length > 2 ? "high" : "medium",
        evidence: tagEvidence(page, nameless),
        count: nameless.length,
        fix: "Put words in the button, or add aria-label with what it does.",
        snippet: { language: "html", code: '<button type="button" aria-label="[Open menu]">…</button>' },
        at: nameless[0],
      });
    },
  },
  {
    id: "link-names",
    area: "access",
    severity: "medium",
    passes: "Links have names",
    why: "A link around an icon or an undescribed image is read out as a web address, letter by letter.",
    run({ page }) {
      const links = page.tags("a").filter((el) => el.attrs.has("href") && usable(el));
      const nameless = links.filter((el) => !accessibleName(page, el) && !mayBeFilledLater(page, el));
      if (!nameless.length) return pass(count(links.length, "link"));
      return problem({
        title: `${count(nameless.length, "link")} ${has(nameless.length)} no text`,
        evidence: tagEvidence(page, nameless),
        count: nameless.length,
        fix: "Add words, describe the image inside the link, or use aria-label.",
        snippet: { language: "html", code: `<a href="${attribute(shorten(nameless[0].attrs.get("href") ?? "", 80))}" aria-label="[Where the link goes]">…</a>` },
        at: nameless[0],
      });
    },
  },
  {
    id: "language",
    area: "access",
    severity: "medium",
    passes: "The page names its language",
    why: "Screen readers need it to choose the right voice, and browsers use it to offer a translation.",
    run(facts) {
      const html = facts.page.first("html");
      const value = html?.attrs.get("lang")?.trim() ?? html?.attrs.get("xml:lang")?.trim() ?? "";
      if (/^[a-z]{2,3}([-_][a-z0-9]+)*$/i.test(value)) return pass(value);
      const guess = guessLanguage(visibleText(facts.page));
      return problem({
        title: value ? `"${value}" is not a language code` : "The page does not name its language",
        evidence: html?.to ? tagEvidence(facts.page, [html]) : [{ text: "There is no <html lang> in the page." }],
        fix: guess ? `The text looks ${guess.name}. If that is right, use the line below.` : "Add the code of the main language of the page.",
        snippet: { language: "html", code: `<html lang="${guess?.code ?? "en"}">` },
        pin: "head",
      });
    },
  },
  {
    id: "heading-order",
    area: "access",
    severity: "low",
    passes: "Headings follow a sensible order",
    why: "Many screen reader users jump from heading to heading. A skipped level feels like a missing chapter.",
    run({ page }) {
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      const headings = headingLevels(page);
      if (headings.length < 2) return pass();
      const jumps = headings.filter((el, i) => i > 0 && Number(el.tag[1]) - Number(headings[i - 1].tag[1]) > 1);
      if (!jumps.length) return pass(count(headings.length, "heading"));
      return problem({
        title: `The headings skip a level in ${count(jumps.length, "place")}`,
        evidence: jumps.slice(0, 5).map((el) => ({ text: `${headings[headings.indexOf(el) - 1].tag} to ${el.tag}: "${shorten(textOf(el, { images: true }), 80)}"`, line: el.line })),
        count: jumps.length,
        fix: "Choose the level by meaning, not by size. Go from h2 to h3, and set the size with CSS.",
        at: jumps[0],
      });
    },
  },
  {
    id: "main-area",
    area: "access",
    severity: "low",
    passes: "The main content is marked",
    why: "The <main> element lets people jump straight past the menu. Reader modes and some AI tools use it too.",
    run({ page }) {
      if (page.tags("main").length || page.elements.some((el) => role(el) === "main")) return pass();
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      return problem({
        title: "The main content is not marked",
        evidence: [{ text: "There is no <main> element in the page." }],
        fix: "Put everything between the header and the footer inside one <main>.",
        snippet: { language: "html", code: "<header>…</header>\n<main id=\"main\">\n  …\n</main>\n<footer>…</footer>" },
        at: page.tags("h1")[0],
      });
    },
  },
  {
    id: "skip-link",
    area: "access",
    severity: "low",
    passes: "Keyboard users can skip the menu",
    why: "Without a skip link, keyboard users press Tab through the whole menu on every page.",
    run({ page }) {
      const title = page.tags("h1")[0];
      // Without a <main>, the main heading marks the start, unless it stands somewhere at the bottom.
      const main = page.tags("main")[0] ?? page.elements.find((el) => role(el) === "main") ?? (title && title.index < page.elements.length * 0.4 ? title : undefined);
      if (!main) return skip("We could not tell where the content starts.");
      const before = page.tags("a", "button").filter((el) => el.index < main.index && usable(el));
      if (before.length < 12) return pass(`${count(before.length, "link or button", "links and buttons")} before the content`);
      const early = page.tags("a").filter((el) => el.attrs.has("href")).slice(0, 8);
      if (early.some((el) => /^#[^/!]/.test(el.attrs.get("href") ?? ""))) return pass();
      return problem({
        title: `There are ${before.length} links and buttons before the content, and no way to skip them`,
        evidence: tagEvidence(page, before.slice(0, 1), () => "The first of them"),
        fix: "Make the first link on the page jump to the content. It can stay invisible until it gets focus.",
        snippet: { language: "html", code: '<a class="skip-link" href="#main">Skip to content</a>' },
        doubt: "A script may add one later.",
        at: before[0],
      });
    },
  },
  {
    id: "zoom",
    area: "access",
    severity: "medium",
    passes: "People can zoom in",
    why: "Many people zoom to read. A page that blocks it shuts them out. iPhones ignore this rule, many Android browsers do not.",
    run({ page }) {
      const tags = page.metas("viewport");
      const content = tags.map((el) => el.attrs.get("content") ?? "").join(",").toLowerCase();
      const largest = Number(content.match(/maximum-scale\s*=\s*([\d.]+)/)?.[1] ?? Infinity);
      const blocked = /user-scalable\s*=\s*(no|0)\b/.test(content);
      if (!blocked && largest >= 2) return pass();
      return problem({
        title: "The page stops people from zooming in",
        evidence: tagEvidence(page, tags),
        fix: "Remove user-scalable and maximum-scale.",
        snippet: { language: "html", code: '<meta name="viewport" content="width=device-width, initial-scale=1">' },
        pin: "head",
      });
    },
  },
  {
    id: "tab-order",
    area: "access",
    severity: "low",
    passes: "The Tab key follows the page",
    why: "A tabindex above 0 pulls an element to the front of the line, and the order stops matching what people see.",
    run({ page }) {
      const forced = page.elements.filter((el) => Number(el.attrs.get("tabindex")) > 0 && usable(el));
      if (!forced.length) return pass();
      return problem({
        title: `${count(forced.length, "element")} ${forced.length === 1 ? "changes" : "change"} the order of the Tab key`,
        evidence: tagEvidence(page, forced),
        count: forced.length,
        fix: "Use tabindex=\"0\" or none at all, and put the elements in the right order in the HTML.",
        at: forced[0],
      });
    },
  },
  {
    id: "frame-titles",
    area: "access",
    severity: "low",
    passes: "Embedded frames have a title",
    why: "A video or a map inside a frame is announced by its title. Without one, people have to enter it to find out.",
    run({ page }) {
      const frames = page.tags("iframe").filter((el) => usable(el) && !isTracker(el) && !/(^|;)\s*(width|height)\s*:\s*[01](px)?\s*(;|$)/i.test(el.attrs.get("style") ?? ""));
      const nameless = frames.filter((el) => !el.attrs.get("title")?.trim() && !accessibleName(page, el));
      if (!nameless.length) return pass(frames.length ? count(frames.length, "frame") : "There are no frames.");
      return problem({
        title: `${count(nameless.length, "embedded frame")} ${has(nameless.length)} no title`,
        evidence: tagEvidence(page, nameless),
        count: nameless.length,
        fix: "Say what is inside.",
        snippet: { language: "html", code: '<iframe title="[Map of our shop]" src="…"></iframe>' },
        at: nameless[0],
      });
    },
  },
  {
    id: "repeated-ids",
    area: "access",
    severity: "low",
    passes: "Every id is used once",
    why: "Labels, menu links and scripts find an element by its id. With two of the same, they always get the first.",
    run({ page }) {
      const repeated = page.repeatedIds().filter(([, list]) => list.every((el) => !el.svg && !closest(el, (item) => item.tag === "svg")));
      if (!repeated.length) return pass();
      const used = new Set(page.elements.flatMap((el) => [el.attrs.get("for"), ...(el.attrs.get("aria-labelledby") ?? "").split(/\s+/), ...(el.attrs.get("aria-describedby") ?? "").split(/\s+/)]));
      const matters = repeated.some(([id]) => used.has(id));
      return problem({
        title: `${count(repeated.length, "id")} ${is(repeated.length)} used more than once`,
        severity: matters ? "medium" : "low",
        evidence: repeated.slice(0, 5).map(([id, list]) => ({ text: `id="${id}"`, code: true, line: list[1].line, note: `${list.length} times${used.has(id) ? ", and a label depends on it" : ""}` })),
        count: repeated.length,
        fix: "Give each element its own id, or use a class.",
        at: repeated[0][1][1],
      });
    },
  },
  {
    id: "contrast",
    area: "access",
    severity: "medium",
    passes: "No unreadable colours in the HTML",
    why: "Pale text on a pale background is hard to read in sunlight, on old screens and with tired eyes.",
    run({ page }) {
      const weak = page.elements.flatMap((el) => {
        const style = inlineStyle(el.attrs.get("style"));
        const text = parseColor(style.get("color") ?? "");
        const background = parseColor(style.get("background-color") ?? style.get("background") ?? "");
        if (!text || !background || text.a < 1 || background.a < 1 || !usable(el) || !textOf(el)) return [];
        const ratio = contrast(text, background);
        return ratio < 3 ? [{ el, ratio }] : [];
      });
      if (!weak.length) return pass("Only colours written into the tags are checked. For the rest, see Google's test.");
      return problem({
        title: `${count(weak.length, "text")} ${is(weak.length)} hard to read against ${weak.length === 1 ? "its" : "their"} background`,
        evidence: weak.slice(0, 5).map(({ el, ratio }) => ({ text: page.source(el), code: true, line: el.line, note: `Contrast ${ratio.toFixed(1)} to 1. Normal text needs 4.5.` })),
        count: weak.length,
        fix: "Make the text darker or the background lighter until the contrast is at least 4.5 to 1.",
        at: weak[0].el,
      });
    },
  },
  {
    id: "noise",
    area: "access",
    severity: "medium",
    passes: "Nothing plays sound or moves without asking",
    why: "Sound that starts by itself drowns out screen readers. Text that moves cannot be read by everyone.",
    run({ page }) {
      const loud = page.tags("audio", "video").filter((el) => el.attrs.has("autoplay") && !el.attrs.has("muted") && usable(el));
      const moving = page.tags("marquee", "blink");
      const found = [...loud, ...moving];
      if (!found.length) return pass();
      return problem({
        title: loud.length ? "Sound may start without asking" : "Text moves across the page and cannot be stopped",
        evidence: tagEvidence(page, found),
        count: found.length,
        fix: loud.length ? "Remove autoplay, or add muted and controls." : "Replace the moving text with a normal line.",
        at: found[0],
      });
    },
  },
  {
    id: "label-targets",
    area: "access",
    severity: "low",
    passes: "Labels point to a field that exists",
    why: "Clicking a label should put the cursor in its field. That only works when for and id match.",
    run({ page }) {
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      const lost = page.tags("label").filter((el) => {
        const target = el.attrs.get("for");
        return target && usable(el) && !page.byId(target) && !page.inside(el, "input", "select", "textarea").length;
      });
      if (!lost.length) return pass();
      return problem({
        title: `${count(lost.length, "label")} ${lost.length === 1 ? "points" : "point"} to a field that is not there`,
        evidence: tagEvidence(page, lost),
        count: lost.length,
        fix: "Make the for value of the label and the id of the field the same.",
        doubt: "A script may add the field later.",
        at: lost[0],
      });
    },
  },
];
