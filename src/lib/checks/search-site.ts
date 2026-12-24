import { guessLanguage } from "@/lib/html/language";
import { isEmptyShell, visibleText } from "@/lib/survey/facts";
import { robotsAnswer } from "@/lib/web/robots";
import { attribute, fileName, NOT_IN_SHELL, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { bytesText, count } from "@/lib/numbers";
import { readStructuredData } from "./structured-data";

const pathOf = (url: URL) => url.pathname + url.search;

/** Mistakes people make when they guess a language code. Country names are not language names. */
const WRONG_LANGUAGE: Record<string, string> = { jp: "ja", cn: "zh", cz: "cs", dk: "da", ua: "uk", gr: "el" };

export const searchSiteChecks: Check[] = [
  {
    id: "robots-allows",
    area: "search",
    severity: "high",
    passes: "robots.txt lets Google read the page",
    why: "robots.txt tells crawlers which parts of a site to stay out of. If this page is on that list, Google cannot read it.",
    run({ site, url }) {
      if (site.robots.state !== "found") return skip("There is no robots.txt to read.");
      const answer = robotsAnswer(site.robots.rules, "googlebot", pathOf(url));
      if (answer.allowed) return pass();
      return problem({
        title: "robots.txt keeps Google away from this page",
        evidence: [{ text: `Disallow: ${answer.rule?.path}`, code: true, line: answer.rule?.line, note: `robots.txt, rules for ${answer.agent === "*" ? "all crawlers" : answer.agent}` }],
        fix: "Delete that line, or make it more specific, when people should find this page through search.",
        snippet: { language: "text", code: `User-agent: *\nAllow: /\n\nSitemap: ${url.origin}/sitemap.xml` },
        doubt: "This is right for pages that should stay out of search.",
        pin: "server",
      });
    },
  },
  {
    id: "robots-file",
    area: "search",
    severity: "low",
    passes: "robots.txt works",
    why: "Crawlers ask for robots.txt first. If the server answers with an error, Google may stop reading the whole site for a while.",
    run({ site }) {
      const { robots } = site;
      if (robots.state === "found") return pass();
      if (robots.state === "missing") return pass("There is none, which means everything is allowed.");
      if (robots.state === "unknown") return skip("The site did not let us read robots.txt.");
      const serverError = robots.status >= 500;
      return problem({
        title: serverError ? `robots.txt answers with an error (${robots.status})` : "The address of robots.txt shows a web page",
        severity: serverError ? "medium" : "low",
        evidence: [{ text: robots.url, note: serverError ? `Status ${robots.status}` : "HTML instead of plain text" }],
        fix: serverError ? "Make the server send the file, or a plain 404 when there is none." : "Put a real text file there, or make the address answer with 404. An app that sends its home page for every address is the usual cause.",
        snippet: { language: "text", code: "User-agent: *\nAllow: /" },
        pin: "server",
      });
    },
  },
  {
    id: "sitemap",
    area: "search",
    severity: "low",
    passes: "There is a sitemap",
    why: "A sitemap lists your pages, so search engines find new ones sooner. It matters most for larger sites.",
    run({ site, url }) {
      const { sitemap } = site;
      if (sitemap.state === "found") return pass(sitemap.url);
      if (sitemap.state === "unknown") return skip("The site did not let us look for a sitemap.");
      if (sitemap.listed) {
        return problem({
          title: "robots.txt points to a sitemap that does not open",
          severity: "medium",
          evidence: [{ text: sitemap.url, note: sitemap.status ? `Status ${sitemap.status}` : "Not a sitemap" }],
          fix: "Correct the address in robots.txt or publish the sitemap there.",
          pin: "server",
        });
      }
      return problem({
        title: "We found no sitemap",
        evidence: [{ text: `${url.origin}/sitemap.xml`, note: "No sitemap at the usual address, and robots.txt names none" }],
        fix: "Most systems can make one for you: WordPress has one at /wp-sitemap.xml, and Next.js, Astro and others have a plugin or a file for it. Then name it in robots.txt.",
        snippet: { language: "text", code: `Sitemap: ${url.origin}/sitemap.xml` },
        doubt: "A site with a handful of pages that link to each other does fine without one. It may also have an address we did not try.",
        pin: "server",
      });
    },
  },
  {
    id: "missing-page",
    area: "search",
    severity: "medium",
    passes: "Pages that do not exist say so",
    why: "When a wrong address answers \"all good\", search engines collect empty pages, and you never notice broken links.",
    run({ site }) {
      const test = site.missingPage;
      if (!test) return skip("We could not test this.");
      if ([404, 410].includes(test.status)) return pass(`Status ${test.status}`);
      if (test.status !== 200) return skip(`The site answered our test address with status ${test.status}.`);
      return problem({
        title: "A page that does not exist answers as if it did",
        evidence: [{ text: test.url, note: `Answered with status 200${test.end !== test.url ? ` after moving to ${test.end}` : ""}` }],
        fix: "Send status 404 for unknown addresses. A friendly page is good, the status code just has to be right. Single-page apps need a rule for this on the server.",
        pin: "server",
      });
    },
  },
  {
    id: "one-address",
    area: "search",
    severity: "medium",
    passes: "With and without www leads to the same place",
    why: "Some people type www and some do not. Both should arrive, and one should send visitors to the other so search engines see a single site.",
    run({ site, url, page }) {
      const { twin } = site;
      if (!twin) return pass("Not needed for this address.");
      if (twin.state === "unknown") return skip(`We could not test ${twin.host}.`);
      if (twin.state === "joined") return pass(`${twin.host} leads to ${url.hostname}`);
      if (twin.state === "separate" && page.links("canonical").length) return pass("Both work, and the canonical link names the main one.");
      return problem({
        title: twin.state === "broken" ? `${twin.host} does not work` : "The site exists twice, with and without www",
        severity: twin.state === "broken" ? "medium" : "low",
        evidence: [{ text: `https://${twin.host}/`, note: twin.detail }],
        fix: twin.state === "broken" ? `Add ${twin.host} in your domain and hosting settings and let it redirect to ${url.hostname}.` : `Choose one and redirect the other to it with status 301.`,
        doubt: twin.state === "broken" ? "Nobody may ever type it. But it costs nothing, and some people do." : undefined,
        pin: "server",
      });
    },
  },
  {
    id: "language-matches",
    area: "search",
    severity: "medium",
    passes: "The page is written in the language it names",
    why: "Browsers use the language to offer a translation, and screen readers use it to choose a voice. A wrong one makes the page sound like nonsense.",
    run(facts) {
      const html = facts.page.first("html");
      const declared = html?.attrs.get("lang")?.trim().toLowerCase().split(/[-_]/)[0];
      if (!html || !declared) return skip("The page does not name a language.");
      if (isEmptyShell(facts.page)) return skip(NOT_IN_SHELL);
      const guess = guessLanguage(visibleText(facts.page));
      if (!guess || guess.accepts.includes(declared)) return pass(declared);
      return problem({
        title: `The page says its language is "${declared}", but most of it looks ${guess.name}`,
        evidence: tagEvidence(facts.page, [html]),
        fix: "Change the lang value to the language of the text. Themes and starter projects often come with \"en\".",
        snippet: { language: "html", code: `<html lang="${guess.code}">` },
        doubt: guess.certain ? undefined : "We guess the language from common short words, so check this one yourself.",
        pin: "head",
      });
    },
  },
  {
    id: "language-links",
    area: "search",
    severity: "low",
    passes: "Links to other languages use real language codes",
    why: "Search engines ignore an hreflang link when its code does not exist.",
    run({ page }) {
      const links = page.links("alternate").filter((el) => el.attrs.has("hreflang"));
      const wrong = links.filter((el) => {
        const code = (el.attrs.get("hreflang") ?? "").trim().toLowerCase();
        const [language, ...rest] = code.split("-");
        return !/^(x-default|[a-z]{2,3}(-[a-z]{4})?(-([a-z]{2}|\d{3}))?)$/.test(code) || language in WRONG_LANGUAGE || rest.at(-1) === "uk";
      });
      if (!wrong.length) return pass(links.length ? count(links.length, "language link") : "None on this page.");
      return problem({
        title: `${count(wrong.length, "language link")} ${wrong.length === 1 ? "uses" : "use"} a code that does not exist`,
        evidence: tagEvidence(page, wrong, (el) => {
          const [language, region] = (el.attrs.get("hreflang") ?? "").toLowerCase().split("-");
          return WRONG_LANGUAGE[language] ? `The code for this language is "${WRONG_LANGUAGE[language]}"` : region === "uk" ? 'The code for the United Kingdom is "gb"' : undefined;
        }),
        count: wrong.length,
        fix: "Use a language code (ISO 639-1), and a country code (ISO 3166-1) after it if you need one: en-GB, pt-BR, hi-IN.",
        pin: "head",
      });
    },
  },
  {
    id: "structured-data",
    area: "search",
    severity: "medium",
    passes: "The structured data can be read",
    why: "Structured data helps search engines show prices, dates, ratings and breadcrumbs. One typing mistake makes the whole block useless.",
    run(facts) {
      const { blocks, errors, gaps } = readStructuredData(facts.page);
      if (!blocks) return skip("This page has no JSON-LD. See the AI answers area.");
      if (errors.length) {
        return problem({
          title: `${count(errors.length, "block")} of structured data cannot be read`,
          evidence: errors.slice(0, 4).map((error) => ({ text: error.near, code: true, line: error.line, note: error.message })),
          count: errors.length,
          fix: "Correct the JSON. A missing comma, a comma after the last item and plain quotes inside a text are the usual causes.",
          pin: "head",
        });
      }
      if (gaps.length) {
        return problem({
          title: "The structured data leaves out required details",
          severity: "low",
          evidence: gaps.slice(0, 5).map((gap) => ({ text: `${gap.type}: ${gap.missing.join(", ")}`, line: gap.line, note: "Missing" })),
          count: gaps.length,
          fix: "Add the missing details, or remove the block. Google shows the extra information only when they are all there.",
          pin: "head",
        });
      }
      return pass(count(blocks, "block"));
    },
  },
  {
    id: "social-image",
    area: "search",
    severity: "medium",
    passes: "Shared links show a picture",
    why: "When someone shares the page on WhatsApp, LinkedIn or Slack, this picture is most of what people see.",
    run({ page, url, site }) {
      const value = page.meta("og:image") || page.meta("og:image:url") || page.meta("og:image:secure_url") || page.meta("twitter:image") || page.meta("twitter:image:src");
      const snippet = { language: "html" as const, code: `<meta property="og:image" content="${url.origin}/social.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">` };
      if (!value) {
        return problem({ title: "Shared links have no picture", evidence: [{ text: "There is no og:image tag in the page." }], fix: "Make one picture of 1200 by 630 pixels with the name of the page on it, and name it inside <head>.", snippet, pin: "head" });
      }
      const tags = page.tags("meta").filter((el) => /^(og|twitter):image/.test(el.attrs.get("property") ?? el.attrs.get("name") ?? ""));
      if (!/^https?:\/\//i.test(value)) {
        return problem({ title: "The picture for shared links has an incomplete address", evidence: tagEvidence(page, tags.slice(0, 1)), fix: "Most apps ignore it unless it starts with https://", snippet: { language: "html", code: `<meta property="og:image" content="${attribute(new URL(value, url).href)}">` }, pin: "head" });
      }
      const image = site.socialImage;
      if (!image) return pass("Named, but we could not open it to check.");
      if ([404, 410].includes(image.status)) {
        return problem({ title: "The picture for shared links does not exist", evidence: [{ text: value, note: `Not found (${image.status})` }], fix: "Upload the picture to that address or correct the tag.", snippet, pin: "head" });
      }
      if (image.image?.type === "svg") {
        return problem({ title: "The picture for shared links is an SVG", severity: "low", evidence: [{ text: value }], fix: "Facebook, LinkedIn, WhatsApp and X do not show SVG files. Use a PNG or JPEG.", snippet, pin: "head" });
      }
      if (image.image?.width && image.image.width < 200) {
        return problem({ title: "The picture for shared links is very small", severity: "low", evidence: [{ text: value, note: `${image.image.width} by ${image.image.height} pixels` }], fix: "Use a picture of about 1200 by 630 pixels.", snippet, pin: "head" });
      }
      if (image.bytes && image.bytes > 5_000_000) {
        return problem({ title: "The picture for shared links is very heavy", severity: "low", evidence: [{ text: value, note: bytesText(image.bytes) }], fix: "Some apps give up on large pictures. Aim for less than 300 kB.", pin: "head" });
      }
      return pass(image.image?.width ? `${image.image.width} by ${image.image.height} pixels` : undefined);
    },
  },
  {
    id: "social-text",
    area: "search",
    severity: "low",
    passes: "Shared links have their own title and text",
    why: "Apps read these tags for the preview card. Without them they guess from the title.",
    run({ page, url }) {
      const missing = ["og:title", "og:description"].filter((name) => !page.meta(name));
      if (!missing.length) return pass();
      return problem({
        title: `Shared links are missing ${missing.length === 2 ? "a title and a text" : missing[0] === "og:title" ? "a title" : "a text"}`,
        evidence: [{ text: `Not in the page: ${missing.join(", ")}` }],
        fix: "Add the tags inside <head>. They can repeat your title and description.",
        snippet: { language: "html", code: `<meta property="og:title" content="[Title for the card]">\n<meta property="og:description" content="[One sentence]">\n<meta property="og:url" content="${attribute(url.origin + url.pathname)}">` },
        pin: "head",
      });
    },
  },
  {
    id: "icon",
    area: "search",
    severity: "low",
    passes: "The site has an icon",
    why: "The small icon appears on tabs, in bookmarks and next to your name in Google.",
    run({ page, site }) {
      const named = [...page.links("icon"), ...page.links("apple-touch-icon"), ...page.links("mask-icon")];
      if (named.length) return pass(count(named.length, "icon"));
      if (site.favicon === "found") return pass("/favicon.ico");
      if (site.favicon === "unknown") return skip("We could not look for an icon.");
      return problem({
        title: "The site has no icon",
        evidence: [{ text: "The page names no icon, and /favicon.ico does not exist." }],
        fix: "Add an SVG or a PNG of at least 48 by 48 pixels.",
        snippet: { language: "html", code: '<link rel="icon" href="/icon.svg" type="image/svg+xml">' },
        pin: "head",
      });
    },
  },
  {
    id: "readable-address",
    area: "search",
    severity: "low",
    passes: "The address is easy to read",
    why: "A short address with real words is easier to share, remember and trust.",
    run({ url }) {
      const session = [...url.searchParams.keys()].find((name) => /^(phpsessid|jsessionid|sid|sessionid|aspsessionid\w*)$/i.test(name)) ?? url.pathname.match(/;jsessionid=/i)?.[0];
      const long = fileName(url).length > 60 && url.pathname.length > 120;
      const crowded = [...url.searchParams.keys()].length > 3;
      if (!session && !long && !crowded) return pass();
      return problem({
        title: session ? "The address contains a session number" : crowded ? "The address carries many settings" : "The address is very long",
        severity: session ? "medium" : "low",
        evidence: [{ text: url.href }],
        fix: session ? "Keep the session in a cookie. In the address it creates endless copies of the page, and sharing the link shares the session." : "Use a few real words, separated by hyphens.",
      });
    },
  },
  {
    id: "text-encoding",
    area: "search",
    severity: "low",
    passes: "The page names its text encoding",
    why: "Without it, a browser has to guess, and letters such as é, ñ or ₹ can turn into nonsense.",
    run({ encoding, page }) {
      if (encoding.declared !== "guess") return pass(encoding.encoding);
      return problem({
        title: "The page does not name its text encoding",
        evidence: [{ text: "No charset in the Content-Type header, and no <meta charset> at the top of the page." }],
        fix: "Make this the first line inside <head>.",
        snippet: { language: "html", code: '<meta charset="utf-8">' },
        pin: "head",
        at: page.first("head"),
      });
    },
  },
];
