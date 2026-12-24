import { AI_CRAWLERS } from "@/data/ai-crawlers";
import { countWords, shorten } from "@/lib/html/page";
import { isEmptyShell, visibleText, type Facts } from "@/lib/survey/facts";
import { robotsAnswer } from "@/lib/web/robots";
import { listEvidence, NOT_IN_SHELL, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";
import { readStructuredData } from "./structured-data";

function blockedCrawlers({ site, url }: Facts, use: "answers" | "training") {
  return AI_CRAWLERS.filter((crawler) => crawler.use === use)
    .map((crawler) => ({ crawler, answer: robotsAnswer(site.robots.rules, crawler.name, url.pathname + url.search) }))
    .filter((item) => !item.answer.allowed);
}

export const aiChecks: Check[] = [
  {
    id: "text-without-scripts",
    area: "ai",
    severity: "high",
    passes: "The text is there before any script runs",
    why: "Google runs scripts before it reads a page. Many AI crawlers and link previews do not, so for them this page is blank.",
    run({ page }) {
      const words = countWords(visibleText(page));
      if (!isEmptyShell(page)) return pass(`${words.toLocaleString("en-US")} words in the HTML`);
      const scripts = page.tags("script").filter((el) => el.attrs.has("src")).length;
      return problem({
        title: "The page is almost empty until JavaScript runs",
        evidence: [{ text: words ? shorten(visibleText(page), 160) : "No text at all.", note: `${count(words, "word")} of text and ${count(scripts, "script file")} in the HTML` }],
        fix: "Let the server send the finished text: use server rendering or static pages. Next.js, Nuxt, SvelteKit and Astro do this by default. For a small React app, a prerender step in the build is often enough.",
        doubt: "Fine for an app behind a login that nobody should find through search.",
        at: page.elements.find((el) => /^(root|app|__next|__nuxt)$/.test(el.attrs.get("id") ?? "")),
      });
    },
  },
  {
    id: "ai-answers",
    area: "ai",
    severity: "medium",
    passes: "AI search tools may read the page",
    why: "These crawlers find pages to quote and link in answers. A page they may not read cannot be a source.",
    run(facts) {
      if (facts.site.robots.state === "unknown") return skip("The site did not let us read robots.txt.");
      const blocked = blockedCrawlers(facts, "answers");
      if (!blocked.length) return pass(`${AI_CRAWLERS.filter((item) => item.use === "answers").length} crawlers looked up in robots.txt`);
      return problem({
        title: `robots.txt keeps ${count(blocked.length, "AI search tool")} away`,
        evidence: listEvidence(blocked, ({ crawler, answer }) => ({ text: crawler.name, line: answer.rule?.line, note: crawler.company })),
        count: blocked.length,
        fix: "If you want to appear in AI answers, allow these names in robots.txt. If you do not, everything is as it should be.",
        snippet: { language: "text", code: blocked.slice(0, 4).map(({ crawler }) => `User-agent: ${crawler.name}\nAllow: /`).join("\n\n") },
        doubt: "Many publishers do this on purpose.",
        pin: "server",
      });
    },
  },
  {
    id: "ai-training",
    area: "ai",
    severity: "note",
    passes: "AI training crawlers are not blocked",
    why: "These crawlers collect text to build AI models. Allowing or blocking them is your choice and does not change your place in search results.",
    run(facts) {
      if (facts.site.robots.state === "unknown") return skip("The site did not let us read robots.txt.");
      const blocked = blockedCrawlers(facts, "training");
      if (!blocked.length) return pass();
      return problem({
        title: `robots.txt asks ${count(blocked.length, "AI training crawler")} to stay away`,
        evidence: listEvidence(blocked, ({ crawler, answer }) => ({ text: crawler.name, line: answer.rule?.line, note: crawler.company })),
        count: blocked.length,
        fix: "Nothing to fix. We show it so that you know, because hosting services sometimes add these rules for you.",
        pin: "server",
      });
    },
  },
  {
    id: "machine-facts",
    area: "ai",
    severity: "low",
    passes: "Facts are written for machines too",
    why: "Structured data states plainly who you are, what a product costs or when an article was written, so nobody has to guess from the layout.",
    run({ page }) {
      const data = readStructuredData(page);
      if (data.types.length) return pass(data.types.slice(0, 5).join(", "));
      if (data.blocks) return skip("The structured data cannot be read. See the Search area.");
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      return problem({
        title: "The page has no structured data",
        evidence: [{ text: "No JSON-LD and no schema.org details in the tags." }],
        fix: "Start with who is behind the site. For an article, a product or an event, use the type that fits it from schema.org.",
        snippet: { language: "html", code: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "[Your name]",\n  "url": "[https://your-site]",\n  "logo": "[https://your-site/logo.png]"\n}\n</script>' },
        pin: "head",
      });
    },
  },
  {
    id: "sections",
    area: "ai",
    severity: "low",
    passes: "Long text is divided by headings",
    why: "AI tools and search engines often quote one passage, not a whole page. Headings show them, and your readers, where each answer starts.",
    run({ page }) {
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      const words = countWords(visibleText(page));
      const headings = page.tags("h2", "h3").length;
      if (words < 700 || headings * 500 >= words || headings >= 8) return pass(`${count(headings, "heading")} for ${words.toLocaleString("en-US")} words`);
      return problem({
        title: `${words.toLocaleString("en-US")} words with only ${count(headings, "heading")} to divide them`,
        evidence: [{ text: `${words.toLocaleString("en-US")} words, ${count(headings, "heading")} (h2 or h3)` }],
        fix: "Add a heading wherever the subject changes. A question that people really ask makes a good heading.",
        at: page.tags("h1")[0],
      });
    },
  },
  {
    id: "quotes-allowed",
    area: "ai",
    severity: "medium",
    passes: "Search engines may quote the page",
    why: "Rules such as nosnippet stop Google from showing any text of the page, both in search results and in AI answers.",
    run({ page, headers }) {
      const pattern = /\bnosnippet\b|max-snippet\s*:\s*0\b/i;
      const tags = page.tags("meta").filter((el) => /^(robots|googlebot)$/i.test(el.attrs.get("name") ?? "") && pattern.test(el.attrs.get("content") ?? ""));
      const header = headers["x-robots-tag"] ?? "";
      if (!tags.length && !pattern.test(header)) return pass();
      return problem({
        title: "The page forbids search engines to quote it",
        evidence: tags.length ? tagEvidence(page, tags) : [{ text: `X-Robots-Tag: ${header}`, code: true }],
        fix: "Remove the rule if you want a description in search results.",
        doubt: "Some publishers set it on purpose.",
        pin: tags.length ? "head" : "server",
      });
    },
  },
  {
    id: "llms-file",
    area: "ai",
    severity: "note",
    passes: "There is an llms.txt",
    why: "llms.txt is a proposal for a short guide that tells AI tools what a site is about. Nobody can promise that any tool reads it.",
    run({ site, url }) {
      if (site.llms.state === "found") return pass(site.llms.url);
      if (site.llms.state === "unknown") return skip("The site did not let us look for it.");
      return problem({
        title: "There is no llms.txt",
        evidence: [{ text: `${url.origin}/llms.txt` }],
        fix: "Optional. It takes ten minutes and may help tools that work with your documentation. It does not cost any points here.",
        snippet: { language: "text", code: `# [Name of the site]\n\n> [One sentence about what it offers]\n\n## Main pages\n\n- [Page name](${url.origin}/): [what a reader finds there]` },
        pin: "server",
      });
    },
  },
];
