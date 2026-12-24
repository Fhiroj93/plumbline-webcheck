import { accessibleName } from "@/lib/html/names";
import { isHidden, shorten, type HtmlPage } from "@/lib/html/page";
import { SafeFetchError, type SafeResponse } from "@/lib/server/safe-fetch";
import type { LinkFact } from "./facts";
import { inTurns, isSameSite, type Fetcher } from "./fetcher";
import type { LinkState } from "./types";

export const MAX_LINKS = 40;

/** Links worth opening: each address once, without the page itself and without jumps inside it. */
export function linksToTest(page: HtmlPage, base: URL): LinkFact[] {
  const found = new Map<string, LinkFact>();
  const self = new URL(base.href);
  self.hash = "";
  for (const el of page.tags("a", "area")) {
    const value = el.attrs.get("href")?.trim();
    if (!value || value.startsWith("#") || isHidden(el)) continue;
    const url = URL.parse(value, base);
    if (!url || !/^https?:$/.test(url.protocol)) continue;
    url.hash = "";
    if (url.href === self.href) continue;
    // Opening these would do something: sign out, empty a basket, delete an entry.
    if (/(log|sign)[-_]?out|unsubscribe|delete|remove|add-to-cart|\/cart\/add/i.test(url.pathname + url.search)) continue;
    const known = found.get(url.href);
    if (!known) found.set(url.href, { url, text: shorten(accessibleName(page, el), 80), el, internal: isSameSite(url, base), state: "untested", answer: "Not opened" });
    else if (!known.text) known.text = shorten(accessibleName(page, el), 80);
  }
  return [...found.values()];
}

/** Half of the places go to the site's own pages and half to other sites, unless one group is small. */
export function chooseLinks(links: LinkFact[], max = MAX_LINKS): LinkFact[] {
  if (links.length <= max) return links;
  const own = links.filter((link) => link.internal);
  const other = links.filter((link) => !link.internal);
  const share = Math.max(Math.ceil(max / 2), max - other.length);
  const chosen = new Set([...own.slice(0, share), ...other.slice(0, max - Math.min(share, own.length))]);
  return links.filter((link) => chosen.has(link));
}

const WORDS: Record<number, string> = { 401: "Asks for a password", 403: "Does not let checkers in", 404: "Not found", 405: "Does not let checkers in", 410: "Removed for good", 429: "Asked us to slow down", 451: "Blocked for legal reasons", 999: "Does not let checkers in" };

/** Only 404 and 410 prove that a page is gone. Everything else may just be aimed at us. */
export function judgeStatus(status: number): { state: LinkState; answer: string } {
  if (status < 400) return { state: "ok", answer: `Works (${status})` };
  if (status === 404 || status === 410) return { state: "broken", answer: `${WORDS[status]} (${status})` };
  if (status >= 500 && status !== 999) return { state: "unsure", answer: `Server error (${status})` };
  return { state: "unsure", answer: `${WORDS[status] ?? "Unusual answer"} (${status})` };
}

function judgeError(error: unknown): { state: LinkState; answer: string } {
  if (!(error instanceof SafeFetchError)) return { state: "unsure", answer: "Could not connect" };
  // EAI_AGAIN means our own name server was busy. Only ENOTFOUND says that the name does not exist.
  if (error.code === "not-found" && error.detail !== "EAI_AGAIN") return { state: "broken", answer: "This website does not exist" };
  const answers: Partial<Record<SafeFetchError["code"], string>> = { timeout: "No answer in time", certificate: "Problem with its certificate", refused: "Refused the connection", "blocked-address": "Private address, not opened", "too-many-redirects": "Too many redirects" };
  return { state: "unsure", answer: answers[error.code] ?? "Could not connect" };
}

function permanentTarget(response: SafeResponse): string | undefined {
  const hops = response.redirects;
  return hops.length && hops.every((hop) => hop.status === 301 || hop.status === 308) ? response.url : undefined;
}

export async function testLinks(links: LinkFact[], fetch: Fetcher, isOver: () => boolean, onProgress: (done: number, total: number) => void): Promise<void> {
  let done = 0;
  onProgress(0, links.length);
  // Own pages and other sites take turns, so that no single server gets all the requests at once.
  const [own, other] = [links.filter((link) => link.internal), links.filter((link) => !link.internal)];
  const mixed = Array.from({ length: Math.max(own.length, other.length) }, (_, i) => [own[i], other[i]]).flat().filter((link) => link !== undefined);
  await inTurns(mixed, 12, async (link) => {
    if (!isOver()) {
      let response: SafeResponse | null = null;
      let result: ReturnType<typeof judgeStatus>;
      try {
        response = await fetch(link.url, { method: "HEAD", timeoutMs: 5000, maxBytes: 2000 });
        result = judgeStatus(response.status);
      } catch (error) {
        result = judgeError(error);
      }
      // Some servers answer HEAD wrongly, so a link is only called broken after a normal request.
      if (result.state !== "ok" && !/does not exist|Private|in time/.test(result.answer) && !isOver()) {
        try {
          response = await fetch(link.url, { timeoutMs: 6000, maxBytes: 4000, headers: { accept: "text/html,*/*;q=0.8" } });
          result = judgeStatus(response.status);
        } catch (error) {
          result = judgeError(error);
        }
      }
      Object.assign(link, result);
      const target = response && result.state === "ok" ? permanentTarget(response) : undefined;
      if (target) Object.assign(link, { state: "moved", movedTo: target, answer: "Works, but moved to a new address" });
    }
    onProgress(++done, links.length);
  });
  // Links we had no time for keep the state "untested".
}
