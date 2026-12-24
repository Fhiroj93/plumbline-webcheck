import { describe, expect, it } from "vitest";
import { survey } from "@/lib/survey/run";
import type { Failure, Report, SurveyEvent } from "@/lib/survey/types";
import { inPage } from "./helpers/facts";
import { marigold, probe } from "./helpers/marigold";
import { fakeWeb, type FakeAnswer } from "./helpers/web";

const home = "https://shop.example/";
const words = "Bread, cakes and stories from a small shop on Temple Lane. ".repeat(10);

async function run(address: string, answers: Record<string, FakeAnswer>) {
  const events: SurveyEvent[] = [];
  const web = fakeWeb(answers);
  await survey(address, { emit: (event) => events.push(event), fetch: web, probe });
  const last = events.at(-1);
  return { events, asked: web.asked, report: last?.type === "report" ? last.report : (null as unknown as Report), failure: last?.type === "failed" ? last.failure : (null as unknown as Failure) };
}
const page = (answer: FakeAnswer) => run("shop.example", { [home]: answer });

describe("a survey", () => {
  it("tells every step as it happens and ends with a report", async () => {
    const { events, report } = await run("marigoldbakery.example", marigold);
    const done = events.flatMap((event) => (event.type === "step" && event.state === "done" ? [event.step] : []));
    expect(done.slice(0, 4)).toEqual(["address", "page", "headers", "structure"]);
    expect(new Set(done)).toEqual(new Set(["address", "page", "headers", "structure", "site", "files", "links", "checks"]));
    expect(events.findIndex((event) => event.type === "outline")).toBeLessThan(events.findIndex((event) => event.type === "count"));
    expect(report.page).toMatchObject({ title: "Home", language: "en", status: 200, protocol: "HTTP/2" });
    expect(report.findings.length).toBeGreaterThan(10);
  });

  it("pins every finding to a part that exists", async () => {
    const { report } = await run("marigoldbakery.example", marigold);
    for (const { pin, id } of report.findings) expect(typeof pin === "number" ? report.outline.blocks[pin] : pin, id).toBeDefined();
  });

  it("opens a link once, does not open ones that do something, and counts a lost page as broken", async () => {
    const { report, asked } = await run("shop.example", { [home]: { body: inPage('<a href="/a">A</a><a href="/a#x">A</a><a href="/logout">Leave</a><a href="/gone">Gone</a><a href="https://other.example/">Other</a>') }, [`${home}a`]: {}, "https://other.example/": { status: 999 } });
    expect(report.links.map((link) => [new URL(link.url).pathname, link.state])).toEqual([["/a", "ok"], ["/gone", "broken"], ["/", "unsure"]]);
    expect(asked.filter((line) => line.includes("logout"))).toEqual([]);
  });

  it("falls back to http for an old site, and says so", async () => {
    const { report } = await run("old.example", { "https://old.example/": { error: ["refused", "ECONNREFUSED"] }, "http://old.example/": { body: inPage(words) } });
    expect(report.page.url).toBe("http://old.example/");
    expect(report.notices.join()).toContain("http address");
    expect(report.findings.map((finding) => finding.id)).toContain("https");
  });

  it("does not fall back when the visitor typed https", async () => {
    const { failure } = await run("https://old.example", { "https://old.example/": { error: ["certificate", "CERT_HAS_EXPIRED"] }, "http://old.example/": { body: inPage(words) } });
    expect(failure).toMatchObject({ code: "certificate" });
    expect(failure.message).toContain("run out");
  });

  it("says when it was sent to another site", async () => {
    const { report } = await run("short.example", { "https://short.example/": { redirects: { to: home } }, [home]: { body: inPage(words) } });
    expect(report.notices[0]).toBe("short.example sent us on to shop.example. This survey is about shop.example.");
  });

  it("surveys the start of a page that is too large", async () => {
    const { report } = await page({ body: inPage(`<p>${"\u0000".repeat(10)}</p>`), size: 9_000_000 });
    expect(report.notices.join()).toContain("only the start of it");
  });

  it("says that a page made by scripts could not be seen", async () => {
    const { report } = await page({ body: '<!doctype html><html lang=en><title>App</title><body><div id="root"></div><script type="module" src="/a.js"></script></body></html>' });
    expect(report.notices.join()).toContain("built by JavaScript");
    expect(report.outline.blocks).toEqual([]);
    expect(report.findings.map((finding) => finding.id)).not.toContain("main-heading");
  });

  it("measures a page in another language without calling its words wrong", async () => {
    const hindi = "यह एक छोटी सी बेकरी है जहाँ सुबह सात बजे गरम रोटी मिलती है। ".repeat(10);
    const { report } = await page({ body: inPage(`<p>${hindi}</p>`).replace('lang="en"', 'lang="hi"') });
    expect(report.findings.map((finding) => finding.id)).not.toContain("language-matches");
    expect(report.outline.words).toBeGreaterThan(100);
  });
});

describe("a survey that cannot start", () => {
  const cases: [string, FakeAnswer, string][] = [
    ["a PDF", { body: "%PDF-1.7", headers: { "content-type": "application/pdf" } }, "not-html"],
    ["a missing page", { status: 404, body: "<h1>Not found</h1>" }, "error-page"],
    ["a server error", { status: 503, body: "busy" }, "error-page"],
    ["a password", { status: 401 }, "needs-login"],
    ["a doorman", { status: 403, body: "<title>Just a moment...</title>" }, "turned-away"],
    ["a doorman who answers 200", { status: 200, body: "<title>Just a moment...</title><script>window._cf_chl_opt={}</script>" }, "turned-away"],
    ["an empty answer", { body: "  \n " }, "empty"],
    ["an unknown name", { error: ["not-found", "ENOTFOUND"] }, "not-found"],
    ["no answer in time", { error: ["timeout"] }, "timeout"],
    ["a circle of redirects", { error: ["too-many-redirects"] }, "too-many-redirects"],
  ];
  it.each(cases)("%s", async (_, answer, code) => {
    const { failure, events } = await page(answer);
    expect(failure.code).toBe(code);
    expect(failure.title.length * failure.message.length * failure.next.length).toBeGreaterThan(0);
    expect(events.filter((event) => event.type === "failed")).toHaveLength(1);
  });

  it.each(["", "not a url", "ftp://a.example", "http://localhost", "http://192.168.0.1", "http://user:pass@a.example", "https://a.example:8080", "javascript:alert(1)", "x".repeat(3000)])("refuses %j", async (address) => {
    const { failure, asked } = await run(address, {});
    expect(["invalid-url", "blocked-address", "not-found", "error-page"]).toContain(failure.code);
    if (failure.code !== "error-page") expect(asked).toEqual([]);
  });

  it("stays out when robots.txt names us, and ignores rules for others", async () => {
    const robots = (body: string) => ({ [home]: { body: inPage(words) }, [`${home}robots.txt`]: { body, headers: { "content-type": "text/plain" } } });
    expect((await run("shop.example", robots("User-agent: Plumbline\nDisallow: /"))).failure.code).toBe("robots-no");
    expect((await run("shop.example", robots("User-agent: OtherBot\nDisallow: /"))).report).not.toBeNull();
  });

  it("gives a second try after a dropped connection", async () => {
    let tries = 0;
    const web = fakeWeb({ [home]: { body: inPage(words) } });
    const events: SurveyEvent[] = [];
    await survey("shop.example", { emit: (event) => events.push(event), probe, fetch: async (url, options) => {
      if (String(url) === home && tries++ === 0) return fakeWeb({ [home]: { error: ["refused", "ECONNRESET"] } })(url, options);
      return web(url, options);
    } });
    expect(events.at(-1)?.type).toBe("report");
  });

  it("turns a fault of our own into a message, not a crash", async () => {
    const events: SurveyEvent[] = [];
    await survey("shop.example", { emit: (event) => events.push(event), probe, fetch: async () => { throw new TypeError("secret internals"); } });
    expect(events.at(-1)).toMatchObject({ type: "failed", failure: { code: "server" } });
    expect(JSON.stringify(events)).not.toContain("secret internals");
  });
});
