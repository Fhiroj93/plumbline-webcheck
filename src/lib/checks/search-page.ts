import { collapse, countWords, shorten, textOf } from "@/lib/html/page";
import { isEmptyShell, visibleText, type Facts } from "@/lib/survey/facts";
import { attribute, firstWords, NOT_IN_SHELL, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";

/** Chinese, Japanese and Korean letters are about twice as wide as Latin ones in search results. */
function shownWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(char) ? 2 : 1), 0);
}

const EMPTY_TITLES = /^(home|homepage|index|untitled|untitled document|document|page|new page|welcome|title|my site|website)$/i;

const titles = ({ page }: Facts) => page.tags("title").map((el) => ({ el, text: collapse(el.children.filter((child) => typeof child === "string").join(" ")) }));

/** A first draft made only from words that are already on the page. */
function titleDraft(facts: Facts): string {
  const heading = facts.page.tags("h1").map((el) => textOf(el, { images: true })).find(Boolean);
  return heading ? shorten(heading, 55) : `[What this page is about] | ${facts.url.hostname.replace(/^www\./, "")}`;
}

function descriptionDraft({ page }: Facts): string {
  const paragraph = page.tags("p").map((el) => textOf(el)).find((text) => text.length > 60);
  return paragraph ? firstWords(paragraph, 155) : "[One or two sentences that say what a visitor finds here]";
}

const canonicalLinks = ({ page }: Facts) => page.links("canonical").filter((el) => el.attrs.get("href"));
const samePlace = (a: URL, b: URL) => a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "");
const plainPath = (url: URL) => url.pathname.replace(/\/(index\.(html?|php))?$/i, "") || "/";

export const searchPageChecks: Check[] = [
  {
    id: "title",
    area: "search",
    severity: "high",
    passes: "The page has a title",
    why: "The title is the blue line people click in search results and the name on the browser tab. Without one, Google makes up its own.",
    run(facts) {
      const found = titles(facts);
      const text = found.find((item) => item.text)?.text;
      const snippet = { language: "html" as const, code: `<title>${attribute(titleDraft(facts))}</title>` };
      if (!text) {
        return problem({
          title: found.length ? "The page title is empty" : "The page has no title",
          evidence: found.length ? tagEvidence(facts.page, found.map((item) => item.el)) : [{ text: "There is no <title> tag in the page." }],
          fix: "Add one title inside <head>. Say what this page is about first, then the name of the site.",
          snippet,
          pin: "head",
        });
      }
      if (EMPTY_TITLES.test(text)) {
        return problem({
          title: `The title only says "${text}"`,
          severity: "medium",
          evidence: tagEvidence(facts.page, [found[0].el], () => text),
          fix: "Replace it with words that describe this page. Someone who sees only the title should know what they will get.",
          snippet,
          pin: "head",
        });
      }
      return pass(`"${shorten(text, 90)}"`);
    },
  },
  {
    id: "title-length",
    area: "search",
    severity: "low",
    passes: "The title fits in search results",
    why: "Google shows about 60 characters of a title and cuts the rest. The important words should survive the cut.",
    run(facts) {
      const text = titles(facts).find((item) => item.text)?.text;
      if (!text) return skip("There is no title to measure.");
      const width = shownWidth(text);
      if (width <= 70) return pass(`${text.length} characters`);
      return problem({
        title: "The title is longer than search results show",
        evidence: [{ text, note: `${text.length} characters` }],
        fix: "Put the most important words first and aim for about 60 characters. A longer title is allowed, the end is just not shown.",
        pin: "head",
      });
    },
  },
  {
    id: "title-repeated",
    area: "search",
    severity: "medium",
    passes: "There is only one title",
    why: "When a page has two titles, browsers use the first and search engines may use either.",
    run(facts) {
      const found = titles(facts).filter((item) => item.text);
      if (found.length < 2) return pass();
      return problem({
        title: `The page has ${found.length} titles`,
        evidence: found.map((item) => ({ text: item.text, line: item.el.line })),
        fix: "Keep one <title> and delete the others. A theme and a plugin that both add a title are the usual cause.",
        pin: "head",
      });
    },
  },
  {
    id: "description",
    area: "search",
    severity: "medium",
    passes: "The page describes itself",
    why: "The description is often the grey text under your title in search results. Without it, Google picks a sentence from the page, and it may not be your best one.",
    run(facts) {
      const tags = facts.page.metas("description");
      if (tags.some((el) => el.attrs.get("content")?.trim())) return pass();
      return problem({
        title: tags.length ? "The description is empty" : "The page has no description",
        evidence: tags.length ? tagEvidence(facts.page, tags) : [{ text: "There is no <meta name=\"description\"> tag in the page." }],
        fix: "Write one or two plain sentences, about 150 characters. The draft below uses words from your page, so read it once before you use it.",
        snippet: { language: "html", code: `<meta name="description" content="${attribute(descriptionDraft(facts))}">` },
        pin: "head",
      });
    },
  },
  {
    id: "description-length",
    area: "search",
    severity: "low",
    passes: "The description has a good length",
    why: "Search results have room for about 155 characters. A very short one wastes the space, a very long one is cut.",
    run(facts) {
      const text = facts.page.metas("description").map((el) => collapse(el.attrs.get("content") ?? "")).find(Boolean);
      if (!text) return skip("There is no description to measure.");
      const width = shownWidth(text);
      if (width >= 50 && width <= 220) return pass(`${text.length} characters`);
      return problem({
        title: width < 50 ? "The description is very short" : "The description is much longer than search results show",
        evidence: [{ text: shorten(text, 320), note: `${text.length} characters` }],
        fix: width < 50 ? "Add what the visitor gets here and why it is worth a click." : "Make sure the first 155 characters work on their own.",
        pin: "head",
      });
    },
  },
  {
    id: "description-repeated",
    area: "search",
    severity: "low",
    passes: "There is only one description",
    why: "Two descriptions leave the choice to the search engine.",
    run(facts) {
      const tags = facts.page.metas("description").filter((el) => el.attrs.get("content")?.trim());
      if (tags.length < 2) return pass();
      return problem({
        title: `The page has ${tags.length} descriptions`,
        evidence: tagEvidence(facts.page, tags),
        fix: "Keep the better one. If you use an SEO plugin, turn off the description in your theme.",
        pin: "head",
      });
    },
  },
  {
    id: "main-heading",
    area: "search",
    severity: "medium",
    passes: "There is a main heading",
    why: "The main heading (h1) tells people, search engines and screen readers what the page is about.",
    run(facts) {
      const headings = facts.page.tags("h1");
      const named = headings.filter((el) => textOf(el, { images: true }) || el.attrs.get("aria-label") || facts.page.inside(el, "svg").length);
      if (named.length) return pass(`"${shorten(textOf(named[0], { images: true }) || named[0].attrs.get("aria-label") || "a picture", 80)}"`);
      if (isEmptyShell(facts.page)) return skip(NOT_IN_SHELL);
      return problem({
        title: headings.length ? "The main heading is empty" : "The page has no main heading",
        evidence: headings.length ? tagEvidence(facts.page, headings) : [{ text: "There is no <h1> in the page.", note: `It has ${count(facts.page.tags("h2", "h3").length, "smaller heading")}.` }],
        fix: "Make the most important line at the top of the page an <h1>. You can keep its size and look with CSS.",
        snippet: { language: "html", code: "<h1>[What this page is about]</h1>" },
        at: headings[0] ?? facts.page.first("main") ?? facts.page.tags("h2", "h3")[0],
      });
    },
  },
  {
    id: "canonical",
    area: "search",
    severity: "low",
    passes: "The page names its main address",
    why: "The same page can often be reached through several addresses, for example with tracking codes at the end. A canonical link tells search engines which one to keep.",
    run(facts) {
      const tags = canonicalLinks(facts);
      const clean = new URL(facts.url.href);
      clean.search = "";
      const snippet = { language: "html" as const, code: `<link rel="canonical" href="${attribute(clean.href)}">` };
      if (!tags.length) {
        return problem({
          title: "The page does not name its main address",
          evidence: [{ text: "There is no <link rel=\"canonical\"> in the page." }],
          fix: "Add a canonical link inside <head> with the full address of this page.",
          snippet,
          pin: "head",
        });
      }
      const addresses = new Set(tags.map((el) => el.attrs.get("href") as string));
      if (addresses.size > 1) {
        return problem({
          title: "The page names two different main addresses",
          severity: "medium",
          evidence: tagEvidence(facts.page, tags),
          fix: "Search engines ignore canonical links that disagree. Keep one.",
          snippet,
          pin: "head",
        });
      }
      const target = URL.parse([...addresses][0], facts.url);
      if (!target) return problem({ title: "The canonical address cannot be read", severity: "medium", evidence: tagEvidence(facts.page, tags), fix: "Write the full address, starting with https://", snippet, pin: "head" });
      if (!samePlace(target, facts.url)) {
        return problem({
          title: "The page tells Google to show another website instead",
          severity: "medium",
          evidence: tagEvidence(facts.page, tags, () => `This page is on ${facts.url.hostname}`),
          fix: `If this page should appear in search results, point the canonical link to ${facts.url.hostname}. A test address or an old domain left in the settings is the usual cause.`,
          doubt: "This is right when the page is a copy of an article that belongs to the other site.",
          snippet,
          pin: "head",
        });
      }
      if (target.protocol === "http:" && facts.url.protocol === "https:") {
        return problem({ title: "The canonical address uses http instead of https", severity: "medium", evidence: tagEvidence(facts.page, tags), fix: "Change it to the https address, so search engines keep the safe version.", snippet, pin: "head" });
      }
      if (plainPath(target) === "/" && plainPath(facts.url) !== "/") {
        return problem({
          title: "The page names the home page as its main address",
          severity: "medium",
          evidence: tagEvidence(facts.page, tags),
          fix: "Every page should name itself. With this setting Google may drop this page from its results.",
          doubt: "This is right when the page shows the same content as the home page.",
          snippet,
          pin: "head",
        });
      }
      return pass(target.href);
    },
  },
  {
    id: "indexable",
    area: "search",
    severity: "high",
    passes: "Search engines may list the page",
    why: "A noindex rule takes the page out of search results completely.",
    run(facts) {
      const tags = facts.page.tags("meta").filter((el) => /^(robots|googlebot)$/i.test(el.attrs.get("name") ?? "") && /\b(noindex|none)\b/i.test(el.attrs.get("content") ?? ""));
      const header = facts.headers["x-robots-tag"] ?? "";
      const inHeader = /(^|,)\s*(googlebot\s*:\s*)?(noindex|none)\b/i.test(header);
      if (!tags.length && !inHeader) return pass();
      return problem({
        title: "The page asks search engines not to list it",
        evidence: tags.length ? tagEvidence(facts.page, tags) : [{ text: `X-Robots-Tag: ${header}`, code: true, note: "Sent by the server" }],
        fix: tags.length ? "Delete the noindex rule when the page is ready for the public. In WordPress, look under Settings, Reading." : "Remove the X-Robots-Tag header in your server or hosting settings when the page is ready for the public.",
        doubt: "This is right for private pages, test pages and thank-you pages.",
        pin: tags.length ? "head" : "server",
      });
    },
  },
  {
    id: "refresh",
    area: "search",
    severity: "medium",
    passes: "The page does not jump somewhere else by itself",
    why: "A timed jump surprises visitors, breaks the back button and is a weak signal for search engines.",
    run(facts) {
      const tags = facts.page.tags("meta").filter((el) => (el.attrs.get("http-equiv") ?? "").toLowerCase() === "refresh");
      if (!tags.length) return pass();
      const jumps = /url\s*=/i.test(tags[0].attrs.get("content") ?? "");
      return problem({
        title: jumps ? "The page sends visitors away with a timer" : "The page reloads itself on a timer",
        severity: jumps ? "medium" : "low",
        evidence: tagEvidence(facts.page, tags),
        fix: jumps ? "Use a real redirect (status 301) in your hosting settings." : "Load only the part that changes, or give people a Refresh button. A reload loses their place and anything they typed.",
        pin: "head",
      });
    },
  },
  {
    id: "thin-content",
    area: "search",
    severity: "low",
    passes: "There is enough text to understand the page",
    why: "Search engines need words to know which questions a page answers.",
    run(facts) {
      if (isEmptyShell(facts.page)) return skip(NOT_IN_SHELL);
      const words = countWords(visibleText(facts.page));
      if (words >= 120) return pass(`${words.toLocaleString("en-US")} words`);
      return problem({
        title: `There ${words === 1 ? "is" : "are"} only ${count(words, "word")} on the page`,
        evidence: [{ text: shorten(visibleText(facts.page), 200) || "No text at all." }],
        fix: "Answer the questions a new visitor would ask: what is it, who is it for, what does it cost, how do they start.",
        doubt: "Fine for a contact page, a login page or an app.",
      });
    },
  },
];
