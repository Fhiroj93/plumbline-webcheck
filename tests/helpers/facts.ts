import { runChecks } from "@/lib/checks";
import type { CheckResults } from "@/lib/checks";
import { parseCss } from "@/lib/html/css";
import { HtmlPage } from "@/lib/html/page";
import { linksToTest } from "@/lib/survey/collect-links";
import type { Facts, MeasuredFile, SiteFacts } from "@/lib/survey/facts";
import { parseRobots } from "@/lib/web/robots";

const found = (url: string, text: string) => ({ state: "found" as const, status: 200, url, text });

/** A site where everything around the page is in order, so a test only has to describe what is wrong. */
export const goodSite = (robots = "User-agent: *\nAllow: /\nSitemap: https://shop.example/sitemap.xml"): SiteFacts => ({
  robots: { ...found("https://shop.example/robots.txt", robots), rules: parseRobots(robots) },
  sitemap: { ...found("https://shop.example/sitemap.xml", "<urlset></urlset>"), listed: true },
  llms: found("https://shop.example/llms.txt", "# Shop"),
  favicon: "found",
  socialImage: { status: 200, bytes: 90_000, image: { type: "jpeg", width: 1200, height: 630 } },
  plainHttp: { state: "moves", end: "https://shop.example/", status: 200 },
  twin: { host: "www.shop.example", state: "joined", detail: "https://shop.example/" },
  missingPage: { url: "https://shop.example/none", status: 404, end: "https://shop.example/none" },
  // Half a day more than a whole number, so that a millisecond between two checks cannot change the number of days.
  tls: { protocol: "h2", version: "TLSv1.3", validFrom: Date.now() - 10 * 86_400_000, validTo: Date.now() + 80.5 * 86_400_000, issuer: "Let's Encrypt" },
});

export const goodHeaders = {
  "content-type": "text/html; charset=utf-8",
  "content-encoding": "br",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "content-security-policy": "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

type Changes = Partial<Omit<Facts, "site" | "files">> & { site?: Partial<SiteFacts>; css?: string; files?: Partial<MeasuredFile>[] };

export function factsFrom(html: string, { css, site, files = [], ...changes }: Changes = {}): Facts {
  const page = new HtmlPage(html);
  const url = changes.url ?? new URL("https://shop.example/");
  const inline = page.tags("style").map((el) => parseCss(el.children.filter((child) => typeof child === "string").join(""), "<style>"));
  return {
    requested: url, url, page, html,
    status: 200,
    headers: goodHeaders,
    cookies: [],
    encoding: { encoding: "utf-8", declared: "header" },
    bytes: html.length,
    sentBytes: Math.round(html.length / 4),
    truncated: false,
    waitMs: 120,
    styles: css ? [...inline, parseCss(css, "style.css")] : inline,
    allStylesRead: true,
    files: files.map((file) => ({ url: new URL("https://shop.example/file"), kind: "script", el: null, internal: true, status: 200, bytes: 1000, headers: { "content-encoding": "br", "cache-control": "max-age=31536000" }, ...file })),
    filesLeftOut: 0,
    links: linksToTest(page, url).map((link) => ({ ...link, state: "ok" as const, answer: "Works (200)" })),
    linkTotal: linksToTest(page, url).length,
    ...changes,
    site: { ...goodSite(), ...site },
  };
}

export const checkPage = (html: string, changes?: Changes): CheckResults => runChecks(factsFrom(html, changes));

/** Puts a piece of HTML into an otherwise healthy page. */
export const inPage = (body: string, head = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Marigold Bakery: bread and cakes on Temple Lane</title>
<meta name="description" content="A small bakery with warm bread from seven in the morning, cakes for big days and a counter where you can taste before you buy.">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="canonical" href="https://shop.example/"><link rel="icon" href="/icon.svg">${head}</head>
<body><main><h1>Warm bread by seven</h1>${body}</main></body></html>`;
