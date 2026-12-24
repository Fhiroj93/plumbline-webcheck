import type { StyleSheet } from "@/lib/html/css";
import type { DecodedPage } from "@/lib/html/decode";
import { countWords, isHidden, textOf, type El, type HtmlPage } from "@/lib/html/page";
import type { ImageInfo } from "@/lib/web/image-size";
import type { Robots } from "@/lib/web/robots";
import type { FileFact, LinkState } from "./types";

/**
 * Everything we learned about a site before judging it. The checks read these facts and never use
 * the network themselves, which keeps them fast, predictable and easy to test.
 */
export interface FetchedText {
  /** "unknown" means the site did not let us find out, which is not the same as "missing". */
  state: "found" | "missing" | "broken" | "unknown";
  status: number;
  url: string;
  text: string;
}

export interface MeasuredFile {
  url: URL;
  kind: FileFact["kind"];
  el: El | null;
  internal: boolean;
  status: number;
  /** Size as sent. Null when the server did not say and we did not read all of it. */
  bytes: number | null;
  headers: Record<string, string>;
  image?: ImageInfo | null;
}

export interface LinkFact {
  url: URL;
  text: string;
  el: El;
  internal: boolean;
  state: LinkState;
  answer: string;
  /** Where a permanent redirect leads. */
  movedTo?: string;
}

export interface TlsFact {
  /** What the server agreed to speak: "h2" is HTTP/2. */
  protocol: string;
  version: string;
  validFrom: number;
  validTo: number;
  issuer: string;
}

export interface SiteFacts {
  robots: FetchedText & { rules: Robots };
  sitemap: FetchedText & { listed: boolean };
  llms: FetchedText;
  /** Result of asking for /favicon.ico, only when the page names no icon. */
  favicon: "found" | "missing" | "unknown";
  socialImage: { status: number; bytes: number | null; image: ImageInfo | null } | null;
  /** What happens to someone who types the address without https. */
  plainHttp: { state: "moves" | "stays" | "closed" | "unknown"; end: string; status: number };
  /** The same address with or without www. */
  twin: { host: string; state: "joined" | "separate" | "broken" | "unknown"; detail: string } | null;
  /** The answer for a page that cannot exist. */
  missingPage: { url: string; status: number; end: string } | null;
  tls: TlsFact | null;
}

export interface Facts {
  requested: URL;
  url: URL;
  status: number;
  headers: Record<string, string>;
  cookies: string[];
  html: string;
  page: HtmlPage;
  encoding: Omit<DecodedPage, "text">;
  bytes: number;
  sentBytes: number;
  truncated: boolean;
  /** Time until the first byte of the answer, without looking up the address and connecting. */
  waitMs: number;
  styles: StyleSheet[];
  /** False when a style sheet could not be read, so "not found in the CSS" proves nothing. */
  allStylesRead: boolean;
  files: MeasuredFile[];
  /** Files we did not measure because there were too many. */
  filesLeftOut: number;
  site: SiteFacts;
  links: LinkFact[];
  linkTotal: number;
}

/** Many checks ask the same two questions about a page, so the answers are kept as long as the page is. */
function once<T>(work: (page: HtmlPage) => T): (page: HtmlPage) => T {
  const known = new WeakMap<HtmlPage, { value: T }>();
  return (page) => {
    const answer = known.get(page) ?? { value: work(page) };
    known.set(page, answer);
    return answer.value;
  };
}

/** The words a visitor can read before any script runs. */
export const visibleText = once((page) => textOf(page.body));
const wordsOnPage = once((page) => countWords(visibleText(page)));

const APP_ROOT = /^(root|app|__next|__nuxt|___gatsby|svelte|q-app|main-app|react-root)$/i;

/**
 * True when the HTML is only a frame that JavaScript fills in later. Checks that look for missing
 * content must not report it as missing then, because we cannot see it.
 */
export const isEmptyShell = once((page) => {
  const words = wordsOnPage(page);
  if (words >= 60) return false;
  const scripts = page.tags("script").filter((el) => el.attrs.has("src") || (el.attrs.get("type") ?? "") === "module").length;
  if (!scripts) return false;
  const emptyRoot = page.elements.some(
    (el) => (APP_ROOT.test(el.attrs.get("id") ?? "") || el.tag === "app-root") && !isHidden(el) && countWords(textOf(el)) < 20,
  );
  const asksForScripts = page.tags("noscript").some((el) => /enable javascript|javascript (is )?(required|disabled)|need to enable/i.test(el.children.filter((child) => typeof child === "string").join(" ")));
  return emptyRoot || asksForScripts || (words < 20 && scripts >= 3);
});
