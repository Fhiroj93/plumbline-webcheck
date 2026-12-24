import { runChecks } from "@/lib/checks";
import { bytesText } from "@/lib/numbers";
import { readTemplateLook } from "@/lib/checks/template-look";
import { decodePage } from "@/lib/html/decode";
import { closest, collapse, HtmlPage, type El } from "@/lib/html/page";
import { parsePublicUrl, SafeFetchError, type SafeResponse } from "@/lib/server/safe-fetch";
import { probeTls } from "@/lib/server/tls-probe";
import { robotsAnswer } from "@/lib/web/robots";
import { collectFiles } from "./collect-files";
import { chooseLinks, linksToTest, testLinks } from "./collect-links";
import { collectSite, readRobots, sameHost } from "./collect-site";
import type { Facts, TlsFact } from "./facts";
import { answerFailure, fetchFailure, OUR_FAULT, ROBOTS_NO } from "./failures";
import { createFetcher, type Fetcher } from "./fetcher";
import { buildOutline } from "./outline";
import { findTechnologies } from "./technologies";
import type { Failure, PageSummary, Report, SurveyEvent } from "./types";

/** The hosting platform stops us after 60 seconds, so we stop ourselves long before that. */
const TOTAL_MS = 32_000;
/** After this moment no new link is opened. */
const LINKS_UNTIL_MS = 26_000;
const PAGE_BYTES = 4_000_000;

interface Options {
  emit: (event: SurveyEvent) => void;
  signal?: AbortSignal;
  /** Replaced only in tests. */
  fetch?: Fetcher;
  probe?: (host: string) => Promise<TlsFact | null>;
}

class Stopped extends Error {
  constructor(readonly failure: Failure) {
    super(failure.code);
  }
}

/** One dropped connection proves nothing, so a quick failure gets a second try. */
async function fetchTwice(fetch: Fetcher, ...request: Parameters<Fetcher>): Promise<SafeResponse> {
  const began = Date.now();
  try {
    return await fetch(...request);
  } catch (error) {
    const isHiccup = error instanceof SafeFetchError && ["refused", "network"].includes(error.code) && Date.now() - began < 5000;
    if (!isHiccup) throw error;
    return fetch(...request);
  }
}

/** Opens the page. Without a typed https://, an old site that only knows http still gets its survey. */
async function openPage(input: string, fetch: Fetcher, onAddress: (address: string, ms: number) => void): Promise<{ response: SafeResponse; requested: URL; notice?: string }> {
  const requested = parsePublicUrl(input);
  const options = { maxBytes: PAGE_BYTES, timeoutMs: 14_000, onAddress, headers: { accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" } };
  try {
    return { requested, response: await fetchTwice(fetch, requested, options) };
  } catch (error) {
    const typedScheme = /^https?:\/\//i.test(input.trim());
    if (typedScheme || !(error instanceof SafeFetchError) || !["refused", "certificate", "network", "timeout"].includes(error.code)) throw error;
    const plain = new URL(requested.href);
    plain.protocol = "http:";
    const response = await fetch(plain, { ...options, timeoutMs: 8000 }).catch(() => {
      throw error;
    });
    // An error page over http is no better than no answer over https. The first problem is the one to report.
    if (response.status >= 400) throw error;
    if (response.url.startsWith("https:")) return { requested, response };
    return { requested, response, notice: `https://${requested.host} did not work (${error.message.replace(/\.$/, "").toLowerCase()}), so this is the survey of the http address.` };
  }
}

function summarise(requested: URL, response: SafeResponse, page: HtmlPage, bytes: number): PageSummary {
  const { headers, timing } = response;
  return {
    requested: requested.href,
    url: response.url,
    title: collapse(page.tags("title")[0]?.children.filter((child) => typeof child === "string").join(" ") ?? "").slice(0, 200),
    description: (page.meta("description") ?? "").slice(0, 400),
    language: page.first("html")?.attrs.get("lang")?.trim().slice(0, 20) ?? "",
    status: response.status,
    bytes,
    sentBytes: response.transferBytes || bytes,
    waitMs: Math.round(timing.firstByte),
    totalMs: Math.round(timing.total),
    server: (headers.server ?? "").slice(0, 60),
    protocol: "",
    headerCount: Object.keys(headers).length + response.setCookies.length,
  };
}

function noticesFor(facts: Facts, isShell: boolean, notice?: string): string[] {
  const notices = notice ? [notice] : [];
  if (!sameHost(facts.requested, facts.url)) notices.push(`${facts.requested.hostname} sent us on to ${facts.url.hostname}. This survey is about ${facts.url.hostname}.`);
  if (facts.truncated) notices.push(`This page is ${facts.page.isCut ? "made of a great many parts" : `larger than ${bytesText(PAGE_BYTES)}`}, so we surveyed only the start of it.`);
  if (isShell) notices.push("This page is built by JavaScript in the browser. We read it before any script runs, so parts of it could not be checked.");
  const untested = facts.links.filter((link) => link.state === "untested").length;
  if (untested) notices.push(`We ran out of time for ${untested} ${untested === 1 ? "link" : "links"}. The site answers slowly.`);
  return notices;
}

export async function survey(input: string, { emit, signal, ...replaced }: Options): Promise<void> {
  const began = Date.now();
  const limit = AbortSignal.timeout(TOTAL_MS);
  const fetch = replaced.fetch ?? createFetcher(signal ? AbortSignal.any([signal, limit]) : limit);
  const probe = replaced.probe ?? probeTls;

  try {
    emit({ type: "step", step: "address", state: "start" });
    let found = false;
    const opened = await openPage(input, fetch, (address, ms) => {
      if (found) return;
      found = true;
      emit({ type: "step", step: "address", state: "done", detail: address, ms: Math.round(ms) });
      emit({ type: "step", step: "page", state: "start" });
    });
    const { response, requested } = opened;
    const url = new URL(response.url);
    const { text: html, encoding, declared } = decodePage(response.body, response.headers["content-type"]);
    const failure = answerFailure(response, html);
    if (failure) throw new Stopped(failure);

    const robotsLater = readRobots(fetch, url.origin);
    const page = new HtmlPage(html);
    const bytes = response.body.length;
    const summary = summarise(requested, response, page, bytes);
    emit({ type: "step", step: "page", state: "done", detail: bytesText(bytes), ms: Math.round(response.timing.total) });
    emit({ type: "page", page: summary });
    emit({ type: "step", step: "headers", state: "done", detail: `${summary.headerCount} headers` });

    const robots = await robotsLater;
    const isNamed = robots.rules.groups.some((group) => group.agents.includes("plumbline"));
    if (isNamed && !robotsAnswer(robots.rules, "plumbline", url.pathname + url.search).allowed) throw new Stopped(ROBOTS_NO);

    const { outline, blockAt } = buildOutline(page, url);
    emit({ type: "outline", outline });
    emit({ type: "step", step: "structure", state: "done", detail: `${outline.elements.toLocaleString("en-US")} elements` });

    const allLinks = linksToTest(page, url);
    const links = chooseLinks(allLinks);
    emit({ type: "step", step: "site", state: "start" });
    emit({ type: "step", step: "files", state: "start" });
    emit({ type: "step", step: "links", state: "start" });
    const [site, files] = await Promise.all([
      collectSite(page, url, robots, fetch, probe).then((facts) => {
        emit({ type: "step", step: "site", state: "done", detail: "robots.txt, sitemap, certificate" });
        return facts;
      }),
      collectFiles(page, url, fetch, (done, total) => emit({ type: "count", step: "files", done, total })).then((result) => {
        emit({ type: "step", step: "files", state: "done", detail: `${result.files.length} files` });
        return result;
      }),
      testLinks(links, fetch, () => Date.now() - began > LINKS_UNTIL_MS, (done, total) => emit({ type: "count", step: "links", done, total })).then(() => {
        emit({ type: "step", step: "links", state: "done", detail: `${links.filter((link) => link.state !== "untested").length} links` });
      }),
    ]);

    emit({ type: "step", step: "checks", state: "start" });
    const facts: Facts = {
      requested, url, page, html, site, links,
      status: response.status,
      headers: response.headers,
      cookies: response.setCookies,
      encoding: { encoding, declared },
      bytes,
      sentBytes: summary.sentBytes,
      truncated: response.truncated || page.isCut,
      waitMs: response.timing.firstByte,
      styles: files.styles,
      allStylesRead: files.allStylesRead,
      files: files.files,
      filesLeftOut: files.leftOut,
      linkTotal: allLinks.length,
    };
    const report = buildReport(facts, { ...summary, protocol: site.tls?.protocol === "h2" ? "HTTP/2" : "HTTP/1.1" }, outline, blockAt, opened.notice);
    emit({ type: "step", step: "checks", state: "done", detail: `${report.findings.length + report.passed.length + report.skipped.length} checks` });
    emit({ type: "report", report });
  } catch (error) {
    if (error instanceof Stopped) emit({ type: "failed", failure: error.failure });
    else if (error instanceof SafeFetchError) emit({ type: "failed", failure: fetchFailure(error) });
    else emit({ type: "failed", failure: OUR_FAULT });
  }
}

/** Judges the facts. Uses no network, so the sample report and the tests go through the same code. */
export function buildReport(facts: Facts, summary: PageSummary, outline: Report["outline"], blockAt: ReturnType<typeof buildOutline>["blockAt"], notice?: string): Report {
  const results = runChecks(facts, ({ at }) => (at ? (isInHead(at) ? "head" : blockAt(at)) : undefined));
  const technologies = findTechnologies(facts);
  const isShell = results.findings.some((finding) => finding.id === "text-without-scripts");
  return {
    version: 1,
    checkedAt: new Date().toISOString(),
    page: summary,
    outline,
    ...results,
    template: readTemplateLook(facts, technologies),
    technologies,
    links: facts.links.map(({ url, text, internal, state, answer, el }) => ({ url: url.href, text, internal, state, answer, line: el.line })),
    linkTotal: facts.linkTotal,
    files: [{ url: facts.url.href, kind: "page", bytes: facts.sentBytes, internal: true }, ...facts.files.map(({ url, kind, bytes, internal }) => ({ url: url.href, kind, bytes, internal }))],
    notices: noticesFor(facts, isShell, notice),
  };
}

const isInHead = (el: El) => closest(el, (item) => item.tag === "head") !== null;
