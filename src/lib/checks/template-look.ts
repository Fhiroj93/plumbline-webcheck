import { LEFTOVERS, STARTER_TITLES, STOCK_PHRASES } from "@/data/stock-phrases";
import { isViolet, parseColor } from "@/lib/html/color";
import { inlineStyle, selectorMatcher, type CssRule } from "@/lib/html/css";
import { closest, collapse, countWords, isHidden, shorten, textOf, type El, type HtmlPage } from "@/lib/html/page";
import { visibleText, type Facts } from "@/lib/survey/facts";
import type { Evidence, TemplateLook, Technology } from "@/lib/survey/types";
import { tagEvidence } from "./helpers";

/**
 * Signs that make a site look like it came out of a kit. They describe the look, not the maker:
 * a person can choose every one of them on purpose, and a machine can avoid them all.
 */
export interface Sign {
  id: string;
  title: string;
  /** Together the signs add up to more than 100. The score stops at 100. */
  points: number;
  /** What to do for a look of your own. */
  idea: string;
  find(context: SignContext): Evidence[];
}

interface SignContext {
  facts: Facts;
  page: HtmlPage;
  text: string;
  /** Style rules that can apply to this page. */
  rules: CssRule[];
  technologies: Technology[];
}

const classes = (el: El) => el.attrs.get("class") ?? "";
const withClass = (page: HtmlPage, pattern: RegExp) => page.elements.filter((el) => pattern.test(classes(el)));
/** Only signs that are shown in colour. Arrows, ticks and © count as plain text. */
const PICTOGRAM = "(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\uFE0F)";
const EMOJI = new RegExp(`^${PICTOGRAM}(?:[\\u{1F3FB}-\\u{1F3FF}]|\\u200d\\p{Extended_Pictographic}\\uFE0F?)*$`, "u");
const STARTS_WITH_EMOJI = new RegExp(`^${PICTOGRAM}`, "u");
const COLOR = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch)\([^)]+\)|\b(?:purple|indigo|violet|blueviolet|rebeccapurple|mediumpurple|darkviolet|slateblue)\b/gi;

function violetGradient(value: string): boolean {
  if (!/gradient\(/i.test(value)) return false;
  const colors = [...value.matchAll(COLOR)].map((match) => parseColor(match[0])).filter((color) => color !== null);
  return colors.length >= 2 && colors.filter(isViolet).length >= 1;
}

const ruleEvidence = (rule: CssRule, property: RegExp): Evidence => {
  const item = rule.declarations.find((declaration) => property.test(declaration.property));
  return { text: shorten(`${rule.selector.slice(0, 60)} { ${item?.property}: ${item?.value} }`, 190), code: true, note: rule.source };
};

/** The words just above the main heading, when they sit in a rounded box of their own. */
function pillAbove(page: HtmlPage, rules: CssRule[]): El | undefined {
  const heading = page.tags("h1")[0];
  if (!heading) return undefined;
  const round = new Set(rules.filter((rule) => rule.declarations.some((item) => item.property === "border-radius" && /^(9{3,}px|1e\d+px|calc\(infinity|[5-9]\dpx|\d{3,}px|[2-9]\d*(\.\d+)?rem)/.test(item.value))).flatMap((rule) => rule.selector.match(/\.[-\w]+/g) ?? []).map((name) => name.slice(1)));
  const isRound = (el: El) => /(^|\s)(rounded-full|pill|badge)(\s|$)/i.test(classes(el)) || classes(el).split(/\s+/).some((name) => round.has(name)) || /border-radius\s*:\s*(\d{3,}|[5-9]\d)px/i.test(el.attrs.get("style") ?? "");
  return page.elements
    .slice(Math.max(0, heading.index - 14), heading.index)
    .reverse()
    .find((el) => {
      const words = textOf(el);
      return !el.svg && isRound(el) && words.length >= 4 && words.length <= 48 && !["a", "button", "nav", "input", "img"].includes(el.tag) && !closest(el, (item) => ["nav", "header", "button"].includes(item.tag)) && !isHidden(el);
    });
}

/** Three neighbours that are built the same way: an icon, a short heading and one paragraph. */
function threeCards(page: HtmlPage): El[] | undefined {
  for (const el of page.elements) {
    const cards = el.children.filter((child): child is El => typeof child !== "string" && !child.svg);
    if (![3, 6].includes(cards.length) || new Set(cards.map((card) => `${card.tag} ${classes(card)}`)).size > 2) continue;
    const alike = cards.every((card) => {
      const inside = page.inside(card);
      const headings = inside.filter((item) => /^h[2-6]$/.test(item.tag));
      const icon = inside.some((item) => (item.tag === "svg" && !closest(item, (at) => at.tag === "button")) || item.tag === "i" || EMOJI.test(textOf(item)) || (item.tag === "img" && Number(item.attrs.get("width")) > 0 && Number(item.attrs.get("width")) <= 80));
      const photo = inside.some((item) => item.tag === "img" && !(Number(item.attrs.get("width")) <= 80));
      const words = countWords(textOf(card));
      return headings.length === 1 && icon && !photo && words >= 6 && words <= 60;
    });
    if (alike) return cards;
  }
  return undefined;
}

const DEFAULT_TOKENS = [/--foreground:\s*(222\.2 84% 4\.9%|240 10% 3\.9%|224 71\.4% 4\.1%|20 14\.3% 4\.1%|0 0% 3\.9%|oklch\(0?\.1(45|41|29|47)\b[^)]*\))/i, /--primary:\s*(222\.2 47\.4% 11\.2%|240 5\.9% 10%|220\.9 39\.3% 11%|24 9\.8% 10%|0 0% 9%|oklch\(0?\.2(05|08|1|16)\b[^)]*\))/i];

export const SIGNS: Sign[] = [
  {
    id: "leftovers",
    title: "Template text that nobody replaced",
    points: 26,
    idea: "Search the page for these words and write your own.",
    find({ facts, page, text }) {
      const title = collapse(page.tags("title").map((el) => textOf(el)).join(" "));
      // Filler inside a code example is there on purpose.
      const examples = page.tags("pre", "code", "samp", "kbd").map((el) => textOf(el)).join(" ");
      const places = `${text} ${page.meta("description") ?? ""}`;
      const found: Evidence[] = STARTER_TITLES.test(title) ? [{ text: title, note: "Title of a starter project" }] : [];
      for (const leftover of LEFTOVERS) {
        const match = places.match(leftover.text);
        // An article about filler text may quote it. A page with its own long text gets the benefit of the doubt.
        if (match && !examples.includes(match[0]) && !(leftover.from === "Filler text" && (places.match(/lorem ipsum/gi)?.length ?? 0) > 4 && /lorem|ipsum/i.test(facts.url.hostname + title))) found.push({ text: match[0], note: leftover.from });
      }
      return found;
    },
  },
  {
    id: "violet-gradient",
    title: "Violet to indigo gradient",
    points: 16,
    idea: "Take your colours from your subject: a photo of your work, your shop, your town.",
    find({ page, rules }) {
      const tags = withClass(page, /\b(from|via|to)-(purple|violet|indigo|fuchsia)-\d+/).filter((el) => /\bbg-(gradient|linear)-/.test(classes(el)));
      const inline = page.elements.filter((el) => violetGradient(el.attrs.get("style") ?? ""));
      const styled = rules.filter((rule) => rule.declarations.some((item) => !item.property.startsWith("--") && violetGradient(item.value)));
      return [...tagEvidence(page, [...tags, ...inline].slice(0, 3)), ...styled.slice(0, 2).map((rule) => ruleEvidence(rule, /background|border-image|mask/))];
    },
  },
  {
    id: "gradient-text",
    title: "Headline filled with a gradient",
    points: 12,
    idea: "One strong colour and a larger size say more.",
    find({ page, rules }) {
      const tags = withClass(page, /\bbg-clip-text\b/).filter((el) => /\btext-transparent\b/.test(classes(el)));
      const styled = rules.filter((rule) => rule.declarations.some((item) => /background-clip$/.test(item.property) && /\btext\b/.test(item.value)) && !/^\.bg-clip-text/.test(rule.selector));
      return [...tagEvidence(page, tags.slice(0, 3), (el) => shorten(textOf(el), 60)), ...styled.slice(0, 2).map((rule) => ruleEvidence(rule, /background-clip$/))];
    },
  },
  {
    id: "pill",
    title: "Small pill above the headline",
    points: 10,
    idea: "Let the headline start the page. If the pill holds real news, give it a sentence.",
    find({ page, rules }) {
      const pill = pillAbove(page, rules);
      return pill ? [{ text: textOf(pill), line: pill.line }] : [];
    },
  },
  {
    id: "three-cards",
    title: "Three equal cards with an icon on top",
    points: 10,
    idea: "Your three points are rarely equal. Make the strongest one large and show it instead of describing it.",
    find({ page }) {
      const cards = threeCards(page);
      return cards ? cards.slice(0, 3).map((card) => ({ text: shorten(textOf(card), 90), line: card.line })) : [];
    },
  },
  {
    id: "phrases",
    title: "Phrases everyone uses",
    points: 14,
    idea: "Say what it does, for whom, in the words a customer would use on the phone.",
    find({ text }) {
      const found = STOCK_PHRASES.flatMap((pattern): Evidence[] => {
        const match = text.match(pattern);
        if (match?.index === undefined) return [];
        const start = text.lastIndexOf(" ", Math.max(0, match.index - 30)) + 1;
        const end = text.indexOf(" ", Math.min(text.length, match.index + match[0].length + 30));
        return [{ text: `…${text.slice(start, end === -1 ? undefined : end)}…`, note: match[0] }];
      });
      return found.length >= 3 ? found : [];
    },
  },
  {
    id: "default-tokens",
    title: "shadcn/ui with its colours unchanged",
    points: 10,
    idea: "Change the primary colour, the corner radius and the font. Those three lines make it yours.",
    find({ facts }) {
      return facts.styles.flatMap((sheet) => {
        const found = DEFAULT_TOKENS.map((pattern) => sheet.text.match(pattern)?.[0]);
        return found.every(Boolean) ? [{ text: found.join("; "), code: true, note: sheet.source }] : [];
      }).slice(0, 2);
    },
  },
  {
    id: "default-font",
    title: "Inter or Geist, the default font",
    points: 6,
    idea: "Pick a typeface with a voice. Google Fonts has hundreds that read well.",
    find({ page, rules, facts }) {
      const name = /(^|[\s"',_])(__)?(inter|geist)(sans|_sans|variable|_[0-9a-f]{6}|\s|["',_]|$)/i;
      const first = (value: string) => value.split(",")[0];
      const body = rules.filter((rule) => /^(\*|html|body|:root|html, ?body|html, ?:host)$/i.test(rule.selector) && rule.declarations.some((item) => (item.property === "font-family" || item.property === "--font-sans") && name.test(first(item.value))));
      const link = page.links("stylesheet").filter((el) => /fonts\.googleapis\.com\/css2?\?family=(Inter|Geist)\b/.test(el.attrs.get("href") ?? "") && !/&family=/.test(el.attrs.get("href") ?? ""));
      const variable = page.tags("html", "body").filter((el) => /(^|\s)(__(inter|geist)_|(inter|geist)_?[0-9a-f]{6,}|geistsans_)/i.test(classes(el)));
      if (!facts.styles.length && !link.length && !variable.length) return [];
      return [...tagEvidence(page, [...variable, ...link].slice(0, 2)), ...body.slice(0, 2).map((rule) => ruleEvidence(rule, /^(font-family|--font-sans)$/))];
    },
  },
  {
    id: "glass",
    title: "Blurred glass panels",
    points: 6,
    idea: "A solid surface reads better and costs phones less work.",
    find({ page, rules }) {
      const tags = withClass(page, /\bbackdrop-blur\b/).filter((el) => /\b(bg|border)-\S+\/\d+/.test(classes(el)) && !["header", "nav"].includes(el.tag));
      const styled = rules.filter((rule) => rule.declarations.some((item) => /backdrop-filter$/.test(item.property) && /blur\((?!0)/.test(item.value)) && !/^\.backdrop-blur|header|nav|sticky|modal|cookie/i.test(rule.selector));
      // One blurred menu bar is common and harmless. Several panels are a style.
      return tags.length + styled.length >= 3 ? [...tagEvidence(page, tags.slice(0, 3)), ...styled.slice(0, 2).map((rule) => ruleEvidence(rule, /backdrop-filter$/))] : [];
    },
  },
  {
    id: "emoji-icons",
    title: "Emoji used as icons",
    points: 9,
    idea: "Draw or choose one set of icons, or leave them out. Emoji look different on every phone.",
    find({ page }) {
      const alone = page.elements.filter((el) => !el.svg && !isHidden(el) && el.children.every((child) => typeof child === "string") && EMOJI.test(textOf(el)));
      const headings = page.tags("h1", "h2", "h3", "h4").filter((el) => STARTS_WITH_EMOJI.test(textOf(el)));
      const found = [...new Set([...alone, ...headings])];
      return found.length >= 3 ? found.slice(0, 5).map((el) => ({ text: shorten(textOf(el), 60) + (EMOJI.test(textOf(el)) ? ` ${shorten(textOf(el.parent ?? el).replace(textOf(el), "").trim(), 50)}` : ""), line: el.line })) : [];
    },
  },
  {
    id: "two-buttons",
    title: "A centred headline with two buttons under it",
    points: 7,
    idea: "Ask for one thing. Better still, let people try it right there.",
    find({ page }) {
      const heading = page.tags("h1")[0];
      if (!heading) return [];
      const centred = closest(heading, (el) => /\btext-center\b|\bcenter\b/.test(classes(el)) || inlineStyle(el.attrs.get("style")).get("text-align") === "center");
      if (!centred) return [];
      const next = page.elements.slice(heading.end, heading.end + 40).filter((el) => el.tag === "a" || el.tag === "button").filter((el) => textOf(el)).slice(0, 3);
      const pair = next.slice(0, 2).filter((el) => /^(get started|start (for )?free|start now|try (it )?(for )?free|learn more|sign up|book a (demo|call)|(watch|view|see|get a|request a?) ?demo|explore|contact( us)?|see how it works|view (our )?work)/i.test(textOf(el)));
      return pair.length === 2 ? [{ text: `${shorten(textOf(heading), 70)}`, line: heading.line, note: pair.map((el) => `"${shorten(textOf(el), 24)}"`).join(" and ") }] : [];
    },
  },
  {
    id: "small-labels",
    title: "A small spaced-out label above every section",
    points: 5,
    idea: "If the heading is clear, the label repeats it. Keep it where it adds something.",
    find({ page }) {
      const labels = withClass(page, /\buppercase\b/).filter((el) => /\btracking-(wide|wider|widest|\[)/.test(classes(el)) && textOf(el).length > 2 && textOf(el).length < 36 && page.elements.slice(el.end, el.end + 3).some((next) => /^h[1-3]$/.test(next.tag)));
      return labels.length >= 3 ? labels.slice(0, 5).map((el) => ({ text: textOf(el), line: el.line })) : [];
    },
  },
  {
    id: "rounded-everything",
    title: "Everything in rounded boxes with soft shadows",
    points: 6,
    idea: "Let some parts stand without a box. Space and size can group things too.",
    find({ page }) {
      const round = withClass(page, /\brounded-(xl|2xl|3xl|\[)/).length;
      const shadow = withClass(page, /\bshadow-(md|lg|xl|2xl)\b/).length;
      return round >= 10 && shadow >= 4 ? [{ text: `${round} rounded boxes and ${shadow} soft shadows` }] : [];
    },
  },
  {
    id: "fade-up",
    title: "Every section fades in while you scroll",
    points: 6,
    idea: "Move one thing that matters. Text that waits for a script stays invisible when the script fails.",
    find({ page }) {
      const aos = page.elements.filter((el) => /^fade/.test(el.attrs.get("data-aos") ?? "") || /\b(wow|fadeInUp|animate-fade|scroll-reveal|elementor-invisible)\b/.test(classes(el)));
      const hidden = page.elements.filter((el) => /opacity:\s*0(;|$)/.test(el.attrs.get("style") ?? "") && /translate[Y3]/i.test(el.attrs.get("style") ?? ""));
      const found = aos.length >= 4 ? aos : hidden.length >= 5 ? hidden : [];
      return found.length ? [...tagEvidence(page, found.slice(0, 2)), { text: `${found.length} parts start invisible` }] : [];
    },
  },
  {
    id: "placeholder-pictures",
    title: "Placeholder or stock pictures",
    points: 8,
    idea: "One real photo from your phone beats ten perfect ones of strangers.",
    find({ page }) {
      const placeholder = page.tags("img").filter((el) => /(placehold\.(co|it)|via\.placeholder\.com|picsum\.photos|dummyimage\.com|placekitten|\/placeholder(-\w+)?\.(svg|png|jpe?g)|source\.unsplash\.com|i\.pravatar\.cc|randomuser\.me)/i.test(el.attrs.get("src") ?? ""));
      const stock = page.tags("img").filter((el) => /images\.(unsplash|pexels)\.com/i.test(`${el.attrs.get("src") ?? ""} ${el.attrs.get("srcset") ?? ""}`));
      const found = placeholder.length ? placeholder : stock.length >= 3 ? stock : [];
      return tagEvidence(page, found.slice(0, 4));
    },
  },
  {
    id: "builder",
    title: "Marks of a website builder",
    points: 8,
    idea: "Nothing wrong with a builder. Change what everyone else leaves as it is: the spacing, the font, the order.",
    find({ technologies }) {
      return technologies.filter((item) => item.kind === "ai-builder" || item.kind === "builder").slice(0, 3).map((item) => ({ text: item.name, note: item.evidence }));
    },
  },
];

export function readTemplateLook(facts: Facts, technologies: Technology[]): TemplateLook {
  const applies = selectorMatcher(facts.page);
  const context: SignContext = { facts, page: facts.page, text: visibleText(facts.page), rules: facts.styles.flatMap((sheet) => sheet.rules).filter((rule) => applies(rule.selector)), technologies };
  const signs = SIGNS.flatMap(({ find, id, title, points, idea }) => {
    const evidence = find(context);
    return evidence.length ? [{ id, title, points, idea, evidence: evidence.slice(0, 5) }] : [];
  });
  return { signs, score: Math.min(100, signs.reduce((sum, sign) => sum + sign.points, 0)), looked: SIGNS.length };
}
