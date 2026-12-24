import net from "node:net";
import type { HtmlPage } from "@/lib/html/page";
import { SafeFetchError, type SafeResponse } from "@/lib/server/safe-fetch";
import { readImageInfo } from "@/lib/web/image-size";
import { parseRobots } from "@/lib/web/robots";
import type { FetchedText, SiteFacts, TlsFact } from "./facts";
import { bareHost, type Fetcher } from "./fetcher";

const looksLikeHtml = (response: SafeResponse) => /html/i.test(response.headers["content-type"] ?? "") || /^\s*<(!doctype html|html|head|body)/i.test(response.body.toString("utf8", 0, 200));

async function fetchText(fetch: Fetcher, url: string, isValid: (response: SafeResponse) => boolean): Promise<FetchedText> {
  try {
    const response = await fetch(url, { maxBytes: 500_000 });
    const text = response.body.toString("utf8");
    if (response.status === 404 || response.status === 410) return { state: "missing", status: response.status, url, text: "" };
    if (response.status >= 500) return { state: "broken", status: response.status, url, text: "" };
    if (response.status >= 400) return { state: "unknown", status: response.status, url, text: "" };
    return isValid(response) ? { state: "found", status: response.status, url: response.url, text } : { state: "broken", status: response.status, url, text: "" };
  } catch {
    return { state: "unknown", status: 0, url, text: "" };
  }
}

export async function readRobots(fetch: Fetcher, origin: string): Promise<SiteFacts["robots"]> {
  const file = await fetchText(fetch, `${origin}/robots.txt`, (response) => !looksLikeHtml(response));
  return { ...file, rules: parseRobots(file.text) };
}

async function readSitemap(fetch: Fetcher, origin: string, listed: string[], isWordPress: boolean): Promise<SiteFacts["sitemap"]> {
  const isSitemap = (response: SafeResponse) => /<(urlset|sitemapindex)[\s>]/i.test(response.body.toString("utf8", 0, 5000)) || /\.(txt|gz)(\?|$)/.test(response.url);
  const named = listed.map((address) => URL.parse(address, origin)?.href).find(Boolean);
  if (named) return { ...(await fetchText(fetch, named, isSitemap)), listed: true };
  let last: FetchedText = { state: "missing", status: 404, url: `${origin}/sitemap.xml`, text: "" };
  for (const path of ["/sitemap.xml", "/sitemap_index.xml", ...(isWordPress ? ["/wp-sitemap.xml"] : [])]) {
    last = await fetchText(fetch, origin + path, isSitemap);
    if (last.state === "found" || last.state === "unknown") return { ...last, listed: false };
  }
  // A web page at /sitemap.xml is the same as no sitemap.
  return { ...last, state: "missing", url: `${origin}/sitemap.xml`, listed: false };
}

async function testPlainHttp(fetch: Fetcher, url: URL): Promise<SiteFacts["plainHttp"]> {
  try {
    const response = await fetch(`http://${url.host}${url.pathname}`, { maxBytes: 2000 });
    const moved = response.url.startsWith("https:");
    return { state: moved ? "moves" : response.status < 400 ? "stays" : "unknown", end: response.url, status: response.status };
  } catch (error) {
    const closed = error instanceof SafeFetchError && error.code === "refused";
    return { state: closed ? "closed" : "unknown", end: "", status: 0 };
  }
}

/** Two-part endings such as .co.in or .ac.uk, so that example.co.in counts as a main address. */
const DOUBLE_ENDING = /\.(ac|co|com|edu|firm|gen|gov|ind|mil|net|nic|or|org|res|sch)\.[a-z]{2}$/;

/** The address with or without www, when people could mix the two up. */
export function twinOf(host: string): string | null {
  if (net.isIP(host)) return null;
  if (host.startsWith("www.")) return host.slice(4);
  const parts = host.split(".").length;
  return parts === 2 || (parts === 3 && DOUBLE_ENDING.test(host)) ? `www.${host}` : null;
}

async function testTwin(fetch: Fetcher, url: URL): Promise<SiteFacts["twin"]> {
  const host = twinOf(url.hostname);
  if (!host) return null;
  try {
    const response = await fetch(`https://${host}/`, { maxBytes: 2000 });
    const end = new URL(response.url).hostname;
    if (end !== host) return { host, state: "joined", detail: response.url };
    return response.status < 400 ? { host, state: "separate", detail: `Answers with status ${response.status} and stays there` } : { host, state: "unknown", detail: `Status ${response.status}` };
  } catch (error) {
    const code = error instanceof SafeFetchError ? error : null;
    if (code?.code === "not-found" && code.detail !== "EAI_AGAIN") return { host, state: "broken", detail: "This name does not exist" };
    if (code?.code === "certificate" && /ALTNAME|EXPIRED/.test(code.detail ?? "")) return { host, state: "broken", detail: "Browsers show a certificate warning" };
    return { host, state: "unknown", detail: "" };
  }
}

async function testMissingPage(fetch: Fetcher, origin: string): Promise<SiteFacts["missingPage"]> {
  // The name tells site owners who read their logs what this request was for.
  const url = `${origin}/plumbline-checks-how-missing-pages-answer`;
  try {
    const response = await fetch(url, { maxBytes: 2000, headers: { accept: "text/html,*/*;q=0.8" } });
    return { url, status: response.status, end: response.url };
  } catch {
    return null;
  }
}

async function testIcon(fetch: Fetcher, page: HtmlPage, origin: string): Promise<SiteFacts["favicon"]> {
  if (page.links("icon").length) return "found";
  try {
    const response = await fetch(`${origin}/favicon.ico`, { maxBytes: 2000 });
    if (response.status === 404 || response.status === 410) return "missing";
    return response.status < 400 ? (looksLikeHtml(response) ? "missing" : "found") : "unknown";
  } catch {
    return "unknown";
  }
}

async function testSocialImage(fetch: Fetcher, page: HtmlPage): Promise<SiteFacts["socialImage"]> {
  const address = page.meta("og:image") || page.meta("og:image:url") || page.meta("og:image:secure_url") || page.meta("twitter:image") || page.meta("twitter:image:src");
  if (!address || !/^https?:\/\//i.test(address)) return null;
  try {
    const response = await fetch(address, { maxBytes: 40_000, headers: { accept: "image/*,*/*;q=0.8" } });
    const stated = Number(response.headers["content-length"]);
    return { status: response.status, bytes: response.truncated ? stated || null : response.body.length, image: readImageInfo(response.body) };
  } catch {
    return null;
  }
}

/** Everything around the page: files at fixed addresses, redirects and the certificate. All at the same time. */
export async function collectSite(page: HtmlPage, url: URL, robots: SiteFacts["robots"], fetch: Fetcher, probe: (host: string) => Promise<TlsFact | null>): Promise<SiteFacts> {
  const { origin } = url;
  const isWordPress = page.html.includes("/wp-content/");
  const [sitemap, llms, favicon, socialImage, plainHttp, twin, missingPage, tls] = await Promise.all([
    readSitemap(fetch, origin, robots.rules.sitemaps, isWordPress),
    fetchText(fetch, `${origin}/llms.txt`, (response) => !looksLikeHtml(response)),
    testIcon(fetch, page, origin),
    testSocialImage(fetch, page),
    url.protocol === "https:" ? testPlainHttp(fetch, url) : ({ state: "unknown", end: "", status: 0 } as const),
    testTwin(fetch, url),
    testMissingPage(fetch, origin),
    url.protocol === "https:" ? probe(url.hostname) : null,
  ]);
  return { robots, sitemap, llms: llms.state === "broken" ? { ...llms, state: "missing" } : llms, favicon, socialImage, plainHttp, twin, missingPage, tls };
}

export const sameHost = (a: URL, b: URL) => bareHost(a.hostname) === bareHost(b.hostname);
