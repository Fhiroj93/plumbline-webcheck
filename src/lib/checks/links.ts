import { accessibleName } from "@/lib/html/names";
import { isHidden, shorten, type El } from "@/lib/html/page";
import { isEmptyShell, type Facts } from "@/lib/survey/facts";
import { is, listEvidence, NOT_IN_SHELL, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";

const href = (el: El) => (el.attrs.get("href") ?? "").trim();
const anchors = ({ page }: Facts) => page.tags("a", "area").filter((el) => el.attrs.has("href"));

const VAGUE = /^(click here|click|here|read more|more|learn more|more info|details|this link|see more|view more)[.!…»>→\s]*$/i;

/** Profile links that a template left without a profile. */
const BARE_PROFILE = /^https?:\/\/(www\.)?(facebook|twitter|x|instagram|linkedin|youtube|github|tiktok|pinterest)\.com\/?(#.*)?$/i;

const PRIVATE_ADDRESS = /^(https?:)?\/\/(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^/]+\.(local|test|localhost))(:\d+)?([/?#]|$)|^file:/i;

export const linkChecks: Check[] = [
  {
    id: "broken-links",
    area: "links",
    severity: "high",
    passes: "The links we opened lead somewhere",
    why: "A dead link sends a visitor to an error page at the moment they wanted to know more.",
    run({ links, linkTotal }) {
      if (!links.length) return linkTotal ? skip("There was no time left to open links.") : pass("There are no links to other pages.");
      const broken = links.filter((link) => link.state === "broken");
      const tested = links.filter((link) => link.state !== "untested");
      if (!broken.length) return tested.some((link) => link.state !== "unsure") ? pass(`${tested.length} of ${count(linkTotal, "link")} opened`) : skip("The sites we asked did not let us open these links.");
      return problem({
        title: `${count(broken.length, "link")} ${broken.length === 1 ? "leads" : "lead"} nowhere`,
        severity: broken.length >= 3 ? "high" : "medium",
        evidence: listEvidence(broken, (link) => ({ text: link.url.href, line: link.el.line, note: `${link.answer}. Link text: "${shorten(link.text || "none", 50)}"` })),
        count: broken.length,
        fix: "Correct the address, link to the new place, or remove the link. If one of your own pages moved, add a redirect from the old address.",
        at: broken[0].el,
      });
    },
  },
  {
    id: "server-error-links",
    area: "links",
    severity: "medium",
    passes: "None of your own pages answered with an error",
    why: "An error from the server often means a page crashes for everyone who opens it.",
    run({ links }) {
      const failing = links.filter((link) => link.internal && /server error/i.test(link.answer));
      if (!failing.length) return pass();
      return problem({
        title: `${count(failing.length, "page")} of your own ${failing.length === 1 ? "answers" : "answer"} with a server error`,
        evidence: listEvidence(failing, (link) => ({ text: link.url.href, line: link.el.line, note: link.answer })),
        count: failing.length,
        fix: "Open the page and look at the error log of your server for the same minute.",
        doubt: "It may have been a short hiccup, or a way to turn checkers away. Try the link yourself.",
        at: failing[0].el,
      });
    },
  },
  {
    id: "private-links",
    area: "links",
    severity: "high",
    passes: "No link points to a private computer",
    why: "Addresses such as localhost work only on the computer where the site was built.",
    run({ page }) {
      const found = page.elements.filter((el) => ["href", "src", "action"].some((name) => PRIVATE_ADDRESS.test((el.attrs.get(name) ?? "").trim())));
      if (!found.length) return pass();
      return problem({
        title: `${count(found.length, "address", "addresses")} only ${found.length === 1 ? "works" : "work"} on the developer's computer`,
        evidence: tagEvidence(page, found),
        count: found.length,
        fix: "Replace them with the public address, or with a path that starts with a slash.",
        at: found[0],
      });
    },
  },
  {
    id: "mistyped-links",
    area: "links",
    severity: "medium",
    passes: "Every link is written correctly",
    why: "Without https:// at the start, a browser looks for \"www.example.com\" as a folder on your own site.",
    run(facts) {
      const found = anchors(facts).filter((el) => {
        const value = href(el);
        return /^www\./i.test(value) || /^(https?|htp|htps|ttps?|hhttps?)(:\/?(?!\/)|;\/\/|\/\/)/i.test(value) || /^https?:\/\/https?[:/;]/i.test(value) || /^(mailto|tel):\s*$/i.test(value) || /^mailto:[^@]*$/i.test(value.split("?")[0]);
      });
      // mailto:?subject=… opens an empty message on purpose, for "share by email" buttons.
      const real = found.filter((el) => !/^mailto:\?/i.test(href(el)));
      if (!real.length) return pass();
      return problem({
        title: `${count(real.length, "link")} ${is(real.length)} written with a mistake`,
        evidence: tagEvidence(facts.page, real),
        count: real.length,
        fix: "Start web links with https://, and give email and phone links an address or a number.",
        at: real[0],
      });
    },
  },
  {
    id: "empty-links",
    area: "links",
    severity: "low",
    passes: "Links go to a place",
    why: "A link to \"#\" jumps to the top of the page. If it opens a menu or a window, it should be a button.",
    run(facts) {
      const found = anchors(facts).filter((el) => /^(#|javascript:\s*(void\(?\s*0?\s*\)?)?\s*;?|)$/i.test(href(el)) && !isHidden(el));
      // "Back to top" with href="#" does what it says.
      const lost = found.filter((el) => !/\btop\b|^[↑▲⌃]$/i.test(accessibleName(facts.page, el)));
      if (!lost.length) return pass();
      return problem({
        title: `${count(lost.length, "link")} ${lost.length === 1 ? "goes" : "go"} nowhere`,
        severity: lost.length > 10 ? "medium" : "low",
        evidence: tagEvidence(facts.page, lost),
        count: lost.length,
        fix: "Give the link a real address, or use a button for things that happen on the page.",
        snippet: { language: "html", code: '<button type="button">[Open the menu]</button>' },
        doubt: "A script may give them something to do, but they still do nothing until it has loaded.",
        at: lost[0],
      });
    },
  },
  {
    id: "bare-profiles",
    area: "links",
    severity: "medium",
    passes: "Profile links lead to a profile",
    why: "A visitor who wants to follow you lands on the front page of the network instead.",
    run(facts) {
      const host = facts.url.hostname.replace(/^www\./, "");
      const found = anchors(facts).filter((el) => BARE_PROFILE.test(href(el)) && !URL.parse(href(el))?.hostname.endsWith(host));
      if (!found.length) return pass();
      return problem({
        title: `${count(found.length, "social link")} ${found.length === 1 ? "leads" : "lead"} to the front page of the network`,
        evidence: tagEvidence(facts.page, found),
        count: found.length,
        fix: "Add your profile name to the address, or remove the icon. These links usually come from a template.",
        at: found[0],
      });
    },
  },
  {
    id: "missing-targets",
    area: "links",
    severity: "low",
    passes: "Jump links have a target",
    why: "A link such as #prices only works when something on the page has that id.",
    run({ page, truncated }) {
      if (isEmptyShell(page)) return skip(NOT_IN_SHELL);
      if (truncated) return skip("The page is too large to read to the end, and the targets may be in the rest.");
      if (page.tags("a").some((el) => /^#!?\//.test(href(el)))) return skip("Links that start with #/ show that a script builds this page, so the targets may come later.");
      const names = new Set(page.tags("a").map((el) => el.attrs.get("name")).filter(Boolean));
      const lost = page.tags("a", "area").filter((el) => {
        const value = href(el);
        if (!/^#[^/!:]/.test(value) || /^#top$/i.test(value) || isHidden(el)) return false;
        if (["role", "aria-controls", "data-toggle", "data-bs-toggle", "onclick"].some((name) => el.attrs.has(name))) return false;
        let id = value.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch {
          // Keep the raw text when it is not valid encoding.
        }
        return !page.byId(id) && !page.byId(value.slice(1)) && !names.has(id);
      });
      if (!lost.length) return pass();
      return problem({
        title: `${count(lost.length, "jump link")} ${lost.length === 1 ? "has" : "have"} no target`,
        evidence: tagEvidence(page, lost),
        count: lost.length,
        fix: "Give the section the id that the link names, for example <section id=\"prices\">.",
        doubt: "A script may add the target later.",
        at: lost[0],
      });
    },
  },
  {
    id: "http-links",
    area: "links",
    severity: "low",
    passes: "Links to your own pages use https",
    why: "Each click on an old http address costs an extra redirect, and the first step is not protected.",
    run(facts) {
      if (facts.url.protocol !== "https:") return skip("The page itself does not use https yet.");
      const site = facts.url.hostname.replace(/^www\./, "");
      const found = anchors(facts).filter((el) => {
        const address = URL.parse(href(el));
        return address?.protocol === "http:" && address.hostname.replace(/^www\./, "") === site;
      });
      if (!found.length) return pass();
      return problem({
        title: `${count(found.length, "link")} to your own site ${found.length === 1 ? "uses" : "use"} http`,
        evidence: tagEvidence(facts.page, found),
        count: found.length,
        fix: "Change http:// to https://, or use a path such as /about.",
        at: found[0],
      });
    },
  },
  {
    id: "moved-links",
    area: "links",
    severity: "low",
    passes: "Links to your own pages go there directly",
    why: "A permanent redirect says the page has a new address. Linking to the old one makes every visitor take a detour.",
    run({ links }) {
      const moved = links.filter((link) => link.internal && link.state === "moved" && link.movedTo);
      if (moved.length < 3) return pass();
      return problem({
        title: `${count(moved.length, "link")} to your own pages ${moved.length === 1 ? "takes" : "take"} a detour`,
        evidence: listEvidence(moved, (link) => ({ text: link.url.href, line: link.el.line, note: `Moved to ${link.movedTo}` })),
        count: moved.length,
        fix: "Link to the new address. Often only the slash at the end is missing or too much.",
        at: moved[0].el,
      });
    },
  },
  {
    id: "vague-links",
    area: "links",
    severity: "low",
    passes: "Link texts say where they lead",
    why: "Many people scan a page by its links. A list of \"Read more, Read more, Read more\" tells them nothing.",
    run({ page }) {
      const found = page.tags("a").filter((el) => el.attrs.has("href") && !isHidden(el) && VAGUE.test(accessibleName(page, el)));
      if (found.length < 3) return pass();
      return problem({
        title: `${count(found.length, "link")} only ${found.length === 1 ? "says" : "say"} something like "${shorten(accessibleName(page, found[0]), 20)}"`,
        evidence: tagEvidence(page, found, (el) => accessibleName(page, el)),
        count: found.length,
        fix: "Name the thing behind the link: \"Read about our prices\". If the design needs short words, add the rest in aria-label.",
        at: found[0],
      });
    },
  },
];
