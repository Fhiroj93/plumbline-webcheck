import { describe, expect, it } from "vitest";
import { contrast, isViolet, parseColor } from "@/lib/html/color";
import { inlineStyle, parseCss, selectorMatcher } from "@/lib/html/css";
import { decodePage } from "@/lib/html/decode";
import { guessLanguage } from "@/lib/html/language";
import { accessibleName } from "@/lib/html/names";
import { countWords, HtmlPage, isHidden, textOf } from "@/lib/html/page";
import { readImageInfo } from "@/lib/web/image-size";
import { parseRobots, robotsAnswer } from "@/lib/web/robots";
import { jpeg } from "./helpers/web";

const first = (html: string, tag: string) => {
  const page = new HtmlPage(html);
  return { page, el: page.tags(tag)[0] };
};

describe("reading HTML", () => {
  it("repairs broken pages the way a browser does", () => {
    const page = new HtmlPage("<title>Bread</title><body><p>One<p>Two <b>bold<i>both</b>italic</i><li>Three");
    expect(page.tags("p")).toHaveLength(2);
    expect(textOf(page.body)).toBe("One Two boldbothitalic Three");
  });

  it("knows the line of every tag, also with Windows line ends", () => {
    expect(first("<!doctype html>\r\n<p>\r\n<img src=a>", "img").el.line).toBe(3);
  });

  it("does not count scripts, styles or hidden parts as text", () => {
    const { page } = first("<p>Seen</p><script>var a = 1</script><style>p{}</style><noscript>off</noscript><template>later</template>", "p");
    expect(textOf(page.body)).toBe("Seen");
  });

  it("knows what is hidden by its parents", () => {
    expect(isHidden(first('<div style="color:red; display : none"><p><a href="/">x</a></p></div>', "a").el)).toBe(true);
    expect(isHidden(first("<div hidden><a>x</a></div>", "a").el)).toBe(true);
    expect(isHidden(first('<div style="display:block"><a>x</a></div>', "a").el)).toBe(false);
  });

  it("reads very deep and very long pages in a short time", () => {
    const began = performance.now();
    expect(new HtmlPage("<div><span>x".repeat(20_000)).elements.length).toBeGreaterThan(30_000);
    const long = new HtmlPage("<p>x</p>".repeat(90_000));
    expect(long.isCut).toBe(true);
    expect(performance.now() - began).toBeLessThan(8000);
  });

  it("counts words in many languages", () => {
    expect(countWords("Warm bread, by 7:30!")).toBe(5);
    expect(countWords("सुबह सात बजे गरम रोटी")).toBe(5);
    expect(countWords("焼きたてのパン")).toBe(4);
    expect(countWords("  –  … ")).toBe(0);
  });
});

describe("names for screen readers", () => {
  it.each([
    ['<a href="/">Home</a>', "a", "Home"],
    ['<a href="/"><img src="l.png" alt="Marigold"></a>', "a", "Marigold"],
    ['<a href="/"><svg><title>Cart</title></svg></a>', "a", "Cart"],
    ['<p id="n">Close</p><button aria-labelledby="n missing">x</button>', "button", "Close"],
    ['<a href="/"><img src="l.png"></a>', "a", ""],
  ])("%s", (html, tag, name) => {
    const { page, el } = first(html, tag);
    expect(accessibleName(page, el)).toBe(name);
  });
});

describe("reading CSS", () => {
  it("keeps going after mistakes, comments and strings with braces", () => {
    const { rules } = parseCss('/* } */ a { content: "}"; color: red } @media (max-width: 700px) { .b { width: 10px } } broken { ', "a.css");
    expect(rules.map((rule) => rule.selector)).toEqual(expect.arrayContaining(["a", ".b"]));
    expect(rules.find((rule) => rule.selector === ".b")?.conditions).toHaveLength(1);
  });

  it("reads inline styles with odd spacing", () => {
    expect(inlineStyle(" COLOR : Red ;; background:url(data:image/png;base64,AA==) ").get("color")).toBe("Red");
  });

  it("knows which rules a page uses", () => {
    const matches = selectorMatcher(new HtmlPage('<p class="hint">x</p>'));
    expect(matches(".hint")).toBe(true);
    expect(matches(".terms")).toBe(false);
  });
});

describe("colours", () => {
  it.each([
    ["#fff", "#000", 21],
    ["rgb(27 63 214)", "#e7e9e4", 6.3],
    ["hsl(0, 0%, 100%)", "white", 1],
  ])("%s on %s", (a, b, ratio) => {
    expect(contrast(parseColor(a)!, parseColor(b)!)).toBeCloseTo(ratio, 0);
  });

  it("knows violet from blue", () => {
    expect(isViolet(parseColor("#8b5cf6")!)).toBe(true);
    expect(isViolet(parseColor("#1b3fd6")!)).toBe(false);
    expect(parseColor("var(--brand)")).toBeNull();
  });
});

describe("text encodings", () => {
  it("reads old pages in windows-1252 and Hindi pages in UTF-8", () => {
    const old = decodePage(Buffer.from("<title>Caf\xe9</title>", "latin1"), "text/html; charset=iso-8859-1");
    expect(old.text).toContain("Café");
    expect(decodePage(Buffer.from("<meta charset=utf-8><p>रोटी"), "text/html").text).toContain("रोटी");
    expect(decodePage(Buffer.from("<p>x"), "text/html; charset=made-up").text).toContain("<p>x");
  });
});

describe("guessing the language", () => {
  it("is sure about long text and says nothing about short text", () => {
    expect(guessLanguage("यह एक छोटी सी बेकरी है जहाँ सुबह सात बजे गरम रोटी मिलती है। ".repeat(5))?.code).toBe("hi");
    expect(guessLanguage("Hello")).toBeNull();
  });
});

describe("robots.txt", () => {
  const rules = parseRobots("\uFEFFUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/menu$\nSitemap: https://a.example/s.xml");
  it("gives each crawler its own group", () => {
    expect(robotsAnswer(rules, "gptbot", "/").allowed).toBe(false);
    expect(robotsAnswer(rules, "ccbot", "/x").allowed).toBe(false);
    expect(robotsAnswer(rules, "googlebot", "/").allowed).toBe(true);
    expect(rules.sitemaps).toEqual(["https://a.example/s.xml"]);
  });
  it("lets the longest rule win", () => {
    expect(robotsAnswer(rules, "googlebot", "/private/list").allowed).toBe(false);
    expect(robotsAnswer(rules, "googlebot", "/private/menu").allowed).toBe(true);
  });
  it("allows everything when the file is empty or nonsense", () => {
    expect(robotsAnswer(parseRobots("<html>not a robots file"), "googlebot", "/").allowed).toBe(true);
  });
});

describe("the size of a picture", () => {
  it("is read from the first bytes", () => {
    expect(readImageInfo(jpeg(1600, 720))).toMatchObject({ type: "jpeg", width: 1600, height: 720 });
    expect(readImageInfo(Buffer.from("GIF89a\x0a\x00\x05\x00".padEnd(40, "\x00"), "latin1"))).toMatchObject({ type: "gif", width: 10, height: 5 });
  });
  it("is unknown for text, empty files and cut-off data", () => {
    for (const data of ["", "hello", "\xff\xd8", "\x89PNG"]) expect(readImageInfo(Buffer.from(data, "latin1"))?.width ?? 0).toBe(0);
  });
});
