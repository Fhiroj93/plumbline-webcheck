import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKS } from "@/lib/checks";
import { checkPage, factsFrom, goodHeaders, goodSite, inPage } from "./helpers/facts";

const good = readFileSync(path.resolve(import.meta.dirname, "fixtures/good.html"), "utf8");
const goodCss = "body { font-size: 17px; } @media (max-width: 700px) { nav { display: block; } }";
const without = (name: string) => Object.fromEntries(Object.entries(goodHeaders).filter(([key]) => key !== name));
const find = (id: string, ...page: Parameters<typeof checkPage>) => checkPage(...page).findings.find((finding) => finding.id === id);
const picture = (changes: object = {}) => ({ kind: "image" as const, url: new URL("https://shop.example/a.jpg"), headers: { "content-type": "image/jpeg", "cache-control": "max-age=31536000" }, image: { type: "jpeg" as const, width: 1600, height: 900 }, ...changes });
const long = "Fresh bread from our own oven and stories about it. ".repeat(12);

describe("the checks", () => {
  it("have unique ids and complete texts", () => {
    expect(new Set(CHECKS.map((check) => check.id)).size).toBe(CHECKS.length);
    for (const check of CHECKS) {
      expect(check.why.length, check.id).toBeGreaterThan(20);
      expect(check.passes, check.id).not.toMatch(/—|!/);
    }
  });

  it("find nothing wrong with a healthy page", () => {
    const { findings } = checkPage(good, { css: goodCss });
    expect(findings.map((finding) => finding.id)).toEqual([]);
  });

  it("survive an empty page, broken tags and text that looks like code", () => {
    for (const html of ["", "<", "<p", "<div><div><p>Hi", "<a href=javascript:alert(1)>x</a><img src=x onerror=alert(1)>", "\u0000\uFFFD", "<table><tr><td>".repeat(3000)]) {
      const results = checkPage(html);
      expect(results.findings.length + results.passed.length + results.skipped.length).toBe(CHECKS.length);
      expect(results.skipped.filter((item) => /failed on our side/.test(item.reason))).toEqual([]);
    }
  });
});

describe("pages that were made to be slow", () => {
  // Each of these once took minutes. A stranger could have kept the server busy with one request.
  it.each([
    ["thousands of tags inside each other", "<table><tr><td>".repeat(8000)],
    ["links inside links", "<div><a href=/x>".repeat(8000)],
    ["a line of dots and dashes", inPage(`<p>${"-.".repeat(100_000)}</p>`)],
    ["one endless word", inPage(`<p>${"a".repeat(1_000_000)}</p>`)],
    ["broken style rules", inPage("", `<style>${"a{b:c;".repeat(50_000)}</style>`)],
  ])("%s", (_, html) => {
    const began = performance.now();
    checkPage(html);
    expect(performance.now() - began).toBeLessThan(6000);
  });
});

/** Every line: what is wrong, the check that has to see it, and words that must be in its title. */
const faults: [string, string, string | RegExp, Parameters<typeof checkPage>][] = [
  ["no title", "title", /no title/i, ["<!doctype html><html lang=en><body><h1>Hi</h1></body></html>"]],
  ["a title that says nothing", "title", "Home", [inPage("").replace(/<title>.*<\/title>/, "<title>Home</title>")]],
  ["two titles", "title-repeated", "2 titles", [inPage("", "<title>Another</title>")]],
  ["no description", "description", "no description", ["<!doctype html><title>A bakery</title><p>Hi"]],
  ["two descriptions", "description-repeated", "2 descriptions", [inPage("", '<meta name="description" content="Another text about the bakery and its bread.">')]],
  ["no main heading", "main-heading", "no main heading", [inPage("<h2>Bread</h2>").replace(/<h1>.*?<\/h1>/, "")]],
  ["an empty main heading", "main-heading", "empty", [inPage("").replace(/<h1>.*?<\/h1>/, "<h1></h1>")]],
  ["a noindex tag", "indexable", /search/i, [inPage("", '<meta name="robots" content="noindex">')]],
  ["a refresh tag", "refresh", /./, [inPage("", '<meta http-equiv="refresh" content="3; url=/new">')]],
  ["a robots.txt that blocks everyone", "robots-allows", /robots/i, [inPage(long), { site: goodSite("User-agent: *\nDisallow: /") }]],
  ["broken structured data", "structured-data", /structured data/i, [inPage(long, '<script type="application/ld+json">{"@type": "Bakery",}</script>')]],
  ["a missing page that answers 200", "missing-page", /does not exist/, [inPage(long), { site: { missingPage: { url: "https://shop.example/x", status: 200, end: "https://shop.example/x" } } }]],
  ["a page in the wrong language", "language-matches", /language/i, [inPage(`<p>${"यह एक छोटी सी बेकरी है जहाँ सुबह सात बजे गरम रोटी मिलती है। ".repeat(8)}</p>`)]],

  ["an image without alt", "image-text", "1 image has no description", [inPage('<img src="/a.jpg" width="600" height="400">')]],
  ["a file name as alt", "image-text-quality", "file name", [inPage('<img src="/a.jpg" alt="IMG_2043.jpg" width="600" height="400">')]],
  ["a field without a label", "field-labels", "1 form field has no label", [inPage('<form><input name="phone"></form>')]],
  ["a field with only a hint", "field-labels", "only a hint", [inPage('<form><input name="phone" placeholder="Phone"></form>')]],
  ["an icon button", "button-names", "1 button has no name", [inPage("<button><svg></svg></button>")]],
  ["an icon link", "link-names", "1 link has no text", [inPage('<a href="/cart"><svg></svg></a>')]],
  ["no language", "language", /language/, [inPage("").replace(' lang="en"', "")]],
  ["a skipped heading level", "heading-order", /skip/, [inPage("<h2>Bread</h2><h4>Rye</h4>")]],
  ["blocked zoom", "zoom", /zoom/, [inPage("").replace("initial-scale=1", "initial-scale=1, user-scalable=no")]],
  ["a positive tabindex", "tab-order", /./, [inPage('<a href="/x" tabindex="3">Next</a>')]],
  ["a frame without a title", "frame-titles", /frame/, [inPage('<iframe src="https://video.example/1" width="600" height="400"></iframe>')]],
  ["an id used twice", "repeated-ids", "1 id", [inPage('<p id="a">1</p><p id="a">2</p>')]],
  ["pale text", "contrast", /hard to read/, [inPage('<p style="color:#bbb;background:#fff">Closed on Mondays</p>')]],

  ["a slow server", "waiting", "2.4 seconds", [inPage(""), { waitMs: 2400 }]],
  ["no compression", "compression", "without compression", [inPage(long.repeat(20)), { headers: without("content-encoding") }]],
  ["scripts in the head", "blocking-scripts", "2 scripts", [inPage("", '<script src="/a.js"></script><script src="/b.js"></script>')]],
  ["a huge picture", "heavy-images", /300 kB/, [inPage(""), { files: [picture({ bytes: 2_600_000 })] }]],
  ["a file that is gone", "missing-files", "1 file has gone missing", [inPage(""), { files: [picture({ status: 404, bytes: null })] }]],
  ["a megabyte of script", "script-weight", "1.4 MB", [inPage(""), { files: [{ bytes: 1_400_000 }] }]],
  ["no caching", "caching", "1 of 1 file has no long caching time", [inPage(""), { files: [{ headers: { "cache-control": "max-age=60" } }] }]],

  ["plain http", "https", /./, [inPage(""), { url: new URL("http://shop.example/") }]],
  ["no HSTS", "hsts", /HTTPS/, [inPage(""), { headers: without("strict-transport-security") }]],
  ["no content policy", "content-policy", "no content security policy", [inPage(""), { headers: without("content-security-policy") }]],
  ["no nosniff", "sniffing", /guess/, [inPage(""), { headers: without("x-content-type-options") }]],
  ["a bare cookie", "cookies", "1 cookie", [inPage(""), { cookies: ["session=abc123; Path=/"] }]],
  ["an http picture on an https page", "mixed-content", /./, [inPage('<img src="http://old.example/a.jpg" alt="Old">')]],
  ["a password form over http", "open-form", /./, [inPage('<form action="http://shop.example/login"><label>Password <input type="password"></label></form>')]],
  ["a server version", "version-numbers", /version/, [inPage(""), { headers: { ...goodHeaders, server: "Apache/2.4.41 (Ubuntu)" } }]],
  ["an old jQuery", "old-libraries", "jQuery 1.12.4", [inPage("", '<script src="/js/jquery-1.12.4.min.js" defer></script>')]],

  ["no viewport", "viewport", "phone", [inPage("").replace(/<meta name="viewport"[^>]*>/, "")]],
  ["a wide box", "fixed-width", "1 box is wider", [inPage('<div style="width:960px">Menu</div>')]],
  ["a text field for email", "keyboard-types", "wrong keyboard", [inPage('<label>Email <input name="email"></label>')]],
  ["tiny text", "small-text", /small/, [inPage("<p>Closed on Mondays</p>"), { css: "p { font-size: 9px }" }]],

  ["a link to nothing", "empty-links", "1 link goes nowhere", [inPage('<a href="#">Order</a>')]],
  ["a link with a mistake", "mistyped-links", "1 link is written with a mistake", [inPage('<a href="www.example.com">Shop</a>')]],
  ["a jump without a target", "missing-targets", "1 jump link", [inPage('<a href="#prices">Prices</a>')]],
  ["vague links", "vague-links", /click here/, [inPage('<a href="/a">click here</a> <a href="/b">Click here</a> <a href="/c">Click here »</a>')]],
  ["a link into a private network", "private-links", /./, [inPage('<a href="http://localhost:3000/">Preview</a>')]],

  ["a page made only by scripts", "text-without-scripts", /JavaScript/, ['<!doctype html><html lang=en><title>App</title><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>']],
  ["a wall in front of AI search", "ai-answers", /AI search/, [inPage(long), { site: goodSite("User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: *\nAllow: /") }]],
];

describe("faults they have to find", () => {
  it.each(faults)("%s", (_, id, words, page) => {
    const finding = find(id, ...page);
    expect(finding, `${id} should be reported`).toBeDefined();
    expect(finding?.title).toMatch(words);
    expect(finding?.evidence.length).toBeGreaterThan(0);
    expect(finding?.fix.length).toBeGreaterThan(10);
  });
});

/** Things that are fine, although they look like a fault. Most of these come from real websites. */
const innocent: [string, string, Parameters<typeof checkPage>][] = [
  ["two main headings, which the HTML standard allows", "main-heading", [inPage("<h1>Second</h1>")]],
  ["small print for a class that the page does not use", "small-text", [inPage("<p>Hi</p>"), { css: ".terms { font-size: 9px }" }]],
  ["an empty alt on a decoration", "image-text", [inPage('<img src="/line.svg" alt="">')]],
  ["a one-pixel counter", "image-text", [inPage('<img src="/count.gif" width="1" height="1">')]],
  ["an image that is the only thing in a link, which is counted there", "image-text", [inPage('<a href="/"><img src="/logo.png"></a>')]],
  ["a button named by aria-label", "button-names", [inPage('<button aria-label="Open menu"><svg></svg></button>')]],
  ["a submit button without a value", "button-names", [inPage('<form><input type="submit"></form>')]],
  ["a field inside its label", "field-labels", [inPage("<label>Name <input name=n></label>")]],
  ["a hidden field", "field-labels", [inPage('<input type="hidden" name="token" value="1">')]],
  ["ids repeated inside drawings", "language", [inPage('<svg><g id="a"/></svg>')]],
  ["a host name that starts with http", "mistyped-links", [inPage('<a href="https://httpwg.org/specs/">The HTTP group</a>')]],
  ["a share-by-mail link", "mistyped-links", [inPage('<a href="mailto:?subject=Bread">Send to a friend</a>')]],
  ["a back-to-top link", "empty-links", [inPage('<a href="#">Back to top</a>')]],
  ["#top, which every browser knows", "missing-targets", [inPage('<a href="#top">Up</a>')]],
  ["jump links in an app whose addresses start with #/", "missing-targets", [inPage('<a href="#/about">About</a><a href="#prices">Prices</a>')]],
  ["jump links in a page we could not read to the end", "missing-targets", [inPage('<a href="#end">End</a>'), { truncated: true }]],
  ["a menu longer than the page when the heading is at the bottom", "skip-link", [`<!doctype html><html lang=en><body>${'<a href="/x">Product</a>'.repeat(60)}<h1>About this shop</h1></body></html>`]],
  ["a gallery that resizes itself", "fixed-width", [inPage('<div style="width:604px" data-original-width="604">Photos</div>')]],
  ["a wide box with a limit", "fixed-width", [inPage('<div style="width:960px;max-width:100%">Menu</div>')]],
  ["an async script", "blocking-scripts", [inPage("", '<script async src="/a.js"></script>')]],
  ["a script with integrity and defer", "script-fingerprint", [inPage("", '<script defer src="https://cdnjs.cloudflare.com/a.js" integrity="sha384-abc" crossorigin="anonymous"></script>')]],
  ["a cookie without a prefix but with every flag", "cookies", [inPage(""), { cookies: ["id=1; Secure; HttpOnly; SameSite=Lax"] }]],
  ["a newer jQuery", "old-libraries", [inPage("", '<script src="/js/jquery-3.7.1.min.js" defer></script>')]],
  ["missing content in a page that scripts fill in", "main-heading", ['<!doctype html><html lang=en><title>App</title><body><div id="root"></div><script type="module" src="/a.js"></script></body></html>']],
];

describe("things they have to leave alone", () => {
  it.each(innocent)("%s", (_, id, page) => {
    expect(find(id, ...page)).toBeUndefined();
  });

  it("does not blame a shop for files on other people's servers", () => {
    const files = [{ internal: false, url: new URL("https://www.googletagmanager.com/gtag/js"), headers: { "cache-control": "max-age=900" }, bytes: 90_000 }];
    expect(find("caching", inPage(""), { files })).toBeUndefined();
  });
});

describe("what a finding never shows", () => {
  it("the value of a cookie or the rest of a secret key", () => {
    const secret = `sk_live_${"4eC39HqLyjWDarjtT1zdp7dc"}`;
    const results = JSON.stringify(checkPage(inPage(`<script>const key = "${secret}"</script>`), { cookies: ["session=top-secret-value; Path=/"] }));
    expect(results).toContain("secret-in-page");
    expect(results).not.toContain(secret);
    expect(results).not.toContain("top-secret-value");
  });

  it("keeps facts free of side effects: the same page gives the same answer", () => {
    const facts = factsFrom(good);
    expect(checkPage(good)).toEqual(checkPage(good));
    expect(facts.page.elements.length).toBeGreaterThan(30);
  });
});
