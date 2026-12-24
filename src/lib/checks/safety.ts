import { isOlder, OLD_LIBRARIES } from "@/data/old-libraries";
import { isHidden, type El } from "@/lib/html/page";
import type { Facts } from "@/lib/survey/facts";
import type { Evidence } from "@/lib/survey/types";
import { has, listEvidence, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { count } from "@/lib/numbers";

const DAY = 86_400_000;
const isHttps = ({ url }: Facts) => url.protocol === "https:";
const NEEDS_HTTPS = "This only makes sense once the site uses HTTPS.";

/** Browsers never open these endings without HTTPS, so the header would add nothing. */
const ALWAYS_HTTPS = /\.(app|dev|page|bank|insurance|new|day|foo|zip|mov|nexus|rsvp|boo|channel|dad|esq|ing|meme|phd|prof|search|gle|google|youtube)$/i;

/** All policies that apply: the header and any <meta> tag. */
export function contentPolicies(facts: Facts): { text: string; el?: El }[] {
  const header = facts.headers["content-security-policy"];
  const tags = facts.page.tags("meta").filter((el) => (el.attrs.get("http-equiv") ?? "").toLowerCase() === "content-security-policy");
  return [...(header ? [{ text: header }] : []), ...tags.map((el) => ({ text: el.attrs.get("content") ?? "", el }))].filter((item) => item.text.trim());
}

export function directive(policy: string, name: string): string[] | null {
  for (const part of policy.split(/[;,](?=\s*[a-z-]+)/i)) {
    const [key, ...values] = part.trim().split(/\s+/);
    if (key.toLowerCase() === name) return values.map((value) => value.toLowerCase());
  }
  return null;
}

const SESSION_NAME = /sess|^sid$|\.sid$|auth|token|jwt|login|remember/i;
const READABLE_ON_PURPOSE = /csrf|xsrf/i;

/** Only the name and the flags of a cookie. Its value may be private, so it never leaves this function. */
function readCookie(raw: string) {
  const [pair, ...flags] = raw.split(";");
  const name = pair.split("=")[0].trim();
  const flag = (wanted: string) => flags.some((item) => item.trim().toLowerCase().split("=")[0] === wanted);
  return { name, secure: flag("secure"), httpOnly: flag("httponly"), sameSite: flag("samesite") };
}

/** Keys that open an account. Public keys, such as the ones for Google Maps, are left out on purpose. */
const SECRETS: [string, RegExp][] = [
  ["Stripe secret key", /\b[sr]k_live_[0-9a-zA-Z]{20,}/],
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\b(?:ghp|gho|ghs|ghu)_[0-9A-Za-z]{36}\b|\bgithub_pat_[0-9A-Za-z_]{40,}/],
  ["OpenAI key", /\bsk-(?:proj-|svcacct-)[0-9A-Za-z_-]{40,}/],
  ["Anthropic key", /\bsk-ant-[0-9A-Za-z_-]{40,}/],
  ["Slack token", /\bxox[abprs]-[0-9A-Za-z-]{20,}/],
  ["SendGrid key", /\bSG\.[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_-]{30,}/],
  ["Private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
];

export const safetyChecks: Check[] = [
  {
    id: "https",
    area: "safety",
    severity: "high",
    passes: "The page uses HTTPS",
    why: "Without HTTPS, anyone on the same Wi-Fi can read and change what is sent. Browsers show \"Not secure\" next to the address.",
    run(facts) {
      if (isHttps(facts)) return pass(facts.site.tls ? facts.site.tls.version.replace("v", " ") : undefined);
      return problem({
        title: "The page does not use HTTPS",
        evidence: [{ text: facts.url.href }],
        fix: "Turn on a free certificate from Let's Encrypt. Most hosting panels have a switch for it. Then redirect the http address to https.",
        pin: "server",
      });
    },
  },
  {
    id: "https-redirect",
    area: "safety",
    severity: "medium",
    passes: "The http address leads to https",
    why: "Old links and people who type the address without https still arrive over the open connection first.",
    run(facts) {
      if (!isHttps(facts)) return skip(NEEDS_HTTPS);
      const { plainHttp } = facts.site;
      if (plainHttp.state === "moves") return pass();
      if (plainHttp.state === "closed") return pass("The http address is closed, which is safe too.");
      if (plainHttp.state === "unknown") return skip("We could not test the http address.");
      return problem({
        title: "The http address stays on http",
        evidence: [{ text: `http://${facts.url.host}/`, note: `Answered with status ${plainHttp.status} and did not move to https` }],
        fix: "Redirect every http address to its https twin with status 301. Many hosts call this \"Force HTTPS\".",
        snippet: { language: "text", code: "RewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]" },
        pin: "server",
      });
    },
  },
  {
    id: "certificate",
    area: "safety",
    severity: "high",
    passes: "The certificate is valid for a while",
    why: "When a certificate runs out, browsers show a full-page warning and most visitors leave.",
    run(facts) {
      const { tls } = facts.site;
      if (!isHttps(facts)) return skip(NEEDS_HTTPS);
      if (!tls) return skip("We could not read the certificate.");
      const now = Date.now();
      const left = tls.validTo - now;
      const days = Math.floor(left / DAY);
      // Certificates live for a year, for 90 days or for 6, so a fixed limit would not fit them all.
      if (left > Math.min(21 * DAY, (tls.validTo - tls.validFrom) * 0.15)) return pass(`${days} days left${tls.issuer ? `, from ${tls.issuer}` : ""}`);
      return problem({
        title: `The certificate runs out in ${count(Math.max(0, days), "day")}`,
        severity: days < 4 ? "high" : "medium",
        evidence: [{ text: `Valid until ${new Date(tls.validTo).toISOString().slice(0, 10)}`, note: tls.issuer ? `From ${tls.issuer}` : undefined }],
        fix: "Renew it now, and check why the automatic renewal did not run.",
        pin: "server",
      });
    },
  },
  {
    id: "hsts",
    area: "safety",
    severity: "medium",
    passes: "Browsers remember to use HTTPS",
    why: "The Strict-Transport-Security header makes the browser use https from the start, so nobody can catch the first request.",
    run(facts) {
      if (!isHttps(facts)) return skip(NEEDS_HTTPS);
      if (ALWAYS_HTTPS.test(facts.url.hostname)) return pass("This ending always uses HTTPS in browsers.");
      const value = facts.headers["strict-transport-security"];
      const age = Number(value?.match(/max-age\s*=\s*"?(\d+)/i)?.[1] ?? 0);
      if (age >= 15_552_000) return pass(`For ${Math.round(age / 86_400)} days`);
      return problem({
        title: value ? "Browsers remember to use HTTPS only for a short time" : "Browsers are not told to always use HTTPS",
        severity: value ? "low" : "medium",
        evidence: [value ? { text: `Strict-Transport-Security: ${value}`, code: true } : { text: "No Strict-Transport-Security header in the answer." }],
        fix: "Add the header once https works on the whole site. Start with a short time if you are unsure, because browsers will refuse http until it runs out.",
        snippet: { language: "http", code: "Strict-Transport-Security: max-age=31536000" },
        pin: "server",
      });
    },
  },
  {
    id: "content-policy",
    area: "safety",
    severity: "medium",
    passes: "A content security policy is set",
    why: "If someone manages to slip a script into your page, for example through a comment, this header can stop it from running.",
    run(facts) {
      const policies = contentPolicies(facts);
      const scripts = policies.map((item) => directive(item.text, "script-src-elem") ?? directive(item.text, "script-src") ?? directive(item.text, "default-src")).filter((list) => list !== null);
      if (!policies.length || !scripts.length) {
        const testing = facts.headers["content-security-policy-report-only"];
        return problem({
          title: testing ? "The content security policy is only being tested" : policies.length ? "The content security policy says nothing about scripts" : "There is no content security policy",
          severity: testing || policies.length ? "low" : "medium",
          evidence: [testing ? { text: "Content-Security-Policy-Report-Only", code: true, note: "Reports problems but does not stop them" } : policies.length ? { text: policies[0].text.slice(0, 200), code: true } : { text: "No Content-Security-Policy header in the answer." }],
          fix: testing ? "When the reports are clean, send the same rules as Content-Security-Policy." : "Start in report-only mode, look at what it would block, then switch it on. The line below allows only your own files.",
          snippet: { language: "http", code: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' https: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'" },
          pin: "server",
        });
      }
      // Several policies are all enforced, so the strictest one decides.
      const weak = scripts.map((list) => {
        const guarded = list.some((value) => /^'(nonce-|sha\d+-|strict-dynamic)/.test(value));
        return guarded ? null : list.find((value) => ["*", "http:", "https:", "data:", "'unsafe-inline'"].includes(value));
      });
      if (weak.some((value) => !value)) return pass();
      return problem({
        title: `The content security policy allows ${weak[0] === "'unsafe-inline'" ? "scripts written into the page" : "scripts from anywhere"}`,
        severity: "low",
        evidence: [{ text: `script-src ${(scripts[0] ?? []).join(" ")}`.slice(0, 220), code: true }],
        fix: weak[0] === "'unsafe-inline'" ? "Allow your own inline scripts with a nonce or a hash, then remove 'unsafe-inline'. The other parts of your policy already help." : "List the servers your scripts really come from.",
        pin: "server",
      });
    },
  },
  {
    id: "framing",
    area: "safety",
    severity: "low",
    passes: "Other sites cannot frame the page",
    why: "Someone could load your page invisibly on top of theirs and trick people into clicking your buttons.",
    run(facts) {
      const header = facts.headers["x-frame-options"];
      const policy = contentPolicies(facts).some((item) => !item.el && directive(item.text, "frame-ancestors"));
      if (header || policy) return pass(header ? `X-Frame-Options: ${header}` : "Set in the content security policy");
      return problem({
        title: "Any website may show this page inside its own",
        evidence: [{ text: "No X-Frame-Options header, and no frame-ancestors rule." }],
        fix: "Allow only your own site. If the page is meant to be embedded elsewhere, leave this as it is.",
        snippet: { language: "http", code: "Content-Security-Policy: frame-ancestors 'self'\nX-Frame-Options: SAMEORIGIN" },
        pin: "server",
      });
    },
  },
  {
    id: "sniffing",
    area: "safety",
    severity: "low",
    passes: "Browsers do not guess file types",
    why: "Some browsers look inside a file and may run it as a script, even if you called it a picture.",
    run({ headers }) {
      if (/nosniff/i.test(headers["x-content-type-options"] ?? "")) return pass();
      return problem({
        title: "Browsers may guess the type of a file",
        evidence: [{ text: "No X-Content-Type-Options header in the answer." }],
        fix: "Add this header. It is safe on every site that sends the right file types.",
        snippet: { language: "http", code: "X-Content-Type-Options: nosniff" },
        pin: "server",
      });
    },
  },
  {
    id: "referrer",
    area: "safety",
    severity: "low",
    passes: "Full addresses are not passed to other sites",
    why: "When someone clicks a link, the next site can be told where they came from. A full address can contain private details.",
    run({ headers, page }) {
      const value = (headers["referrer-policy"] ?? page.meta("referrer") ?? "").toLowerCase();
      const policy = value.split(",").map((item) => item.trim()).filter(Boolean).at(-1) ?? "";
      if (!["unsafe-url", "no-referrer-when-downgrade"].includes(policy)) return pass(policy || "Browsers use a safe rule when none is set.");
      return problem({
        title: "The full address of the page is sent to other sites",
        evidence: [{ text: `Referrer-Policy: ${policy}`, code: true }],
        fix: "Use the safe default, which only sends the name of your site.",
        snippet: { language: "http", code: "Referrer-Policy: strict-origin-when-cross-origin" },
        pin: "server",
      });
    },
  },
  {
    id: "permissions",
    area: "safety",
    severity: "note",
    passes: "Camera, microphone and location are limited",
    why: "This header switches off features you do not use, also for the frames and scripts of other companies on your page.",
    run({ headers }) {
      if (headers["permissions-policy"]) return pass();
      return problem({
        title: "No limits on camera, microphone and location",
        evidence: [{ text: "No Permissions-Policy header in the answer." }],
        fix: "A small extra. Browsers ask the visitor in any case.",
        snippet: { language: "http", code: "Permissions-Policy: camera=(), microphone=(), geolocation=()" },
        pin: "server",
      });
    },
  },
  {
    id: "cookies",
    area: "safety",
    severity: "medium",
    passes: "Cookies are protected",
    why: "A login cookie that scripts can read, or that travels without HTTPS, can be stolen and used to sign in as someone else.",
    run(facts) {
      const cookies = facts.cookies.map(readCookie);
      const open = cookies.flatMap((cookie): Evidence[] => {
        const issues = [
          isHttps(facts) && !cookie.secure ? "no Secure" : "",
          !cookie.httpOnly && SESSION_NAME.test(cookie.name) && !READABLE_ON_PURPOSE.test(cookie.name) ? "no HttpOnly" : "",
        ].filter(Boolean);
        return issues.length ? [{ text: cookie.name, code: true, note: `Missing: ${issues.join(" and ").replace(/no /g, "")}` }] : [];
      });
      if (!open.length) return pass(cookies.length ? count(cookies.length, "cookie") : "The page sets no cookies in its first answer.");
      const login = open.some((item) => item.note?.includes("HttpOnly"));
      return problem({
        title: `${count(open.length, "cookie")} ${has(open.length)} no full protection`,
        severity: login ? "medium" : "low",
        evidence: open.slice(0, 5),
        count: open.length,
        fix: "Secure sends the cookie only over HTTPS. HttpOnly hides it from scripts. SameSite keeps it away from requests that start on other sites.",
        snippet: { language: "http", code: `Set-Cookie: ${open[0].text}=…; Path=/; Secure; HttpOnly; SameSite=Lax` },
        pin: "server",
      });
    },
  },
  {
    id: "mixed-content",
    area: "safety",
    severity: "high",
    passes: "Everything on the page loads over HTTPS",
    why: "Browsers block scripts, styles and frames that come over http on a secure page, so that part of the page simply does not work.",
    run(facts) {
      if (!isHttps(facts)) return skip(NEEDS_HTTPS);
      const upgraded = contentPolicies(facts).some((item) => /upgrade-insecure-requests/i.test(item.text));
      const open = (value?: string) => /^http:\/\//i.test(value?.trim() ?? "");
      const active = [...facts.page.tags("script", "iframe", "embed").filter((el) => open(el.attrs.get("src"))), ...facts.page.links("stylesheet").filter((el) => open(el.attrs.get("href")))];
      const passive = facts.page.tags("img", "audio", "video", "source").filter((el) => open(el.attrs.get("src")));
      if (upgraded || (!active.length && !passive.length)) return pass(upgraded ? "The policy upgrades them." : undefined);
      const found = active.length ? active : passive;
      return problem({
        title: active.length ? `${count(active.length, "file")} ${active.length === 1 ? "is" : "are"} blocked because ${active.length === 1 ? "it comes" : "they come"} over http` : `${count(passive.length, "picture or video", "pictures and videos")} ${passive.length === 1 ? "is" : "are"} named with http`,
        severity: active.length ? "high" : "low",
        evidence: tagEvidence(facts.page, found),
        count: found.length,
        fix: active.length ? "Change http:// to https:// in these addresses." : "Browsers try https for these by themselves and drop them if it fails. Change the addresses to https://.",
        at: found[0],
      });
    },
  },
  {
    id: "open-form",
    area: "safety",
    severity: "high",
    passes: "Forms send their data over HTTPS",
    why: "Whatever people type into this form travels unprotected.",
    run({ page }) {
      const open = page.tags("form").filter((el) => /^http:\/\//i.test(el.attrs.get("action")?.trim() ?? "") && !isHidden(el));
      if (!open.length) return pass();
      return problem({ title: `${count(open.length, "form")} ${open.length === 1 ? "sends its" : "send their"} data without HTTPS`, evidence: tagEvidence(page, open), count: open.length, fix: "Change the action to an https address.", at: open[0] });
    },
  },
  {
    id: "secret-in-page",
    area: "safety",
    severity: "high",
    passes: "No secret keys in the HTML",
    why: "Anyone can read the source of a page. Programs search the web for such keys all day and use them within minutes.",
    run({ html }) {
      const found = SECRETS.flatMap(([name, pattern]) => {
        const match = html.match(pattern);
        return match ? [{ name, start: match[0].slice(0, 8), line: html.slice(0, match.index).split("\n").length }] : [];
      });
      if (!found.length) return pass();
      return problem({
        title: `The page shows ${found.length === 1 ? "what looks like a secret key" : `${found.length} secret keys`}`,
        evidence: found.map((item) => ({ text: `${item.start}…`, code: true, line: item.line, note: `Looks like a ${item.name}. We hide the rest.` })),
        fix: "Cancel this key now and make a new one. Deleting it from the page is not enough, because copies may exist. Then use the new key only on a server.",
        doubt: "It may be a made-up example in an article.",
        pin: "head",
      });
    },
  },
  {
    id: "version-numbers",
    area: "safety",
    severity: "low",
    passes: "The server does not tell its exact version",
    why: "When a hole is found in one version, attackers look for servers that announce it. This is a small detail, not a hole by itself.",
    run({ headers, page }) {
      const shown: Evidence[] = ["server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "x-generator"]
        .filter((name) => /\d+\.\d+/.test(headers[name] ?? ""))
        .map((name) => ({ text: `${name}: ${headers[name]}`, code: true }));
      for (const el of page.metas("generator")) if (/\d+\.\d+/.test(el.attrs.get("content") ?? "")) shown.push({ text: page.source(el), code: true, line: el.line });
      if (!shown.length) return pass();
      return problem({ title: "The site tells everyone which version it runs", evidence: shown.slice(0, 5), fix: "Turn off version numbers in the server settings: ServerTokens Prod on Apache, server_tokens off on nginx, expose_php = Off for PHP. Keeping the software up to date matters more.", pin: "server" });
    },
  },
  {
    id: "old-libraries",
    area: "safety",
    severity: "medium",
    passes: "No outdated libraries in the file names",
    why: "Holes in old versions are public, and there are ready-made programs that look for them.",
    run({ page, url }) {
      const found = page.tags("script").flatMap((el) => {
        const src = el.attrs.get("src");
        if (!src) return [];
        const address = URL.parse(src, url)?.pathname ?? src;
        return OLD_LIBRARIES.flatMap((library) => {
          const version = address.match(library.pattern)?.[1];
          return version && isOlder(version, library.safeFrom) ? [{ el, library, version }] : [];
        });
      });
      if (!found.length) return pass("Only versions written in file names can be seen.");
      return problem({
        title: `${[...new Set(found.map((item) => `${item.library.name.replace(/ [34]$/, "")} ${item.version}`))].slice(0, 2).join(" and ")} ${found.length === 1 ? "has" : "have"} known security holes`,
        evidence: listEvidence(found, (item) => ({ text: page.source(item.el), code: true, line: item.el.line, note: item.library.reason })),
        count: found.length,
        fix: `Update to the newest version (at least ${found[0].library.safeFrom}) and test the parts of the page that use it.`,
        doubt: "Some systems, WordPress among them, repair an old version without changing its number.",
        at: found[0].el,
      });
    },
  },
  {
    id: "script-fingerprint",
    area: "safety",
    severity: "low",
    passes: "Scripts from public libraries are pinned",
    why: "If a public library server is broken into, your visitors would run the changed file. A fingerprint makes the browser refuse it.",
    run({ page }) {
      const open = page.tags("script").filter((el) => /^(https?:)?\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|code\.jquery\.com|stackpath\.bootstrapcdn\.com|maxcdn\.bootstrapcdn\.com|ajax\.aspnetcdn\.com)\//i.test(el.attrs.get("src") ?? "") && !el.attrs.has("integrity"));
      if (!open.length) return pass();
      return problem({
        title: `${count(open.length, "script")} from a public library server ${has(open.length)} no fingerprint`,
        evidence: tagEvidence(page, open),
        count: open.length,
        fix: "Copy the tag with its integrity value from the library's website, or host the file yourself. Name an exact version, because the fingerprint fits only one.",
        snippet: { language: "html", code: `<script src="${open[0].attrs.get("src")}" integrity="[sha384-…]" crossorigin="anonymous"></script>` },
        at: open[0],
      });
    },
  },
];
