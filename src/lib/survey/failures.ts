import type { SafeFetchCode, SafeFetchError, SafeResponse } from "@/lib/server/safe-fetch";
import type { Failure } from "./types";

/** Every way a survey can end without a drawing, each with what happened and what to do next. */

const CERTIFICATES: [RegExp, string, string][] = [
  [/EXPIRED/, "The certificate of this site has run out.", "Renew it in your hosting panel, then check why the automatic renewal did not run."],
  [/ALTNAME|HOSTNAME/i, "The certificate belongs to a different address.", "Ask your host to issue a certificate that names this exact address. A missing www version is the usual cause."],
  [/SELF_SIGNED|DEPTH_ZERO/, "The certificate was signed by the site itself, so browsers do not trust it.", "Replace it with a free certificate from Let's Encrypt."],
  [/UNABLE_TO|ISSUER|LEAF|CHAIN/, "The server does not send the whole certificate chain.", "Install the full chain (often a file called fullchain.pem). Some browsers repair this by themselves, many programs do not."],
];

const NEXT_SAFE: Record<SafeFetchCode, Omit<Failure, "code" | "detail">> = {
  "invalid-url": { title: "That is not a web address", message: "We need something like example.com or https://example.com/about.", next: ["Check for spaces and typing mistakes.", "Leave out port numbers such as :3000. Only public sites can be checked."] },
  "blocked-address": { title: "That address is private", message: "It points to a computer inside a private network, so we do not open it.", next: ["Put the site online first. Vercel, Netlify and GitHub Pages do that for free.", "Then check the public address."] },
  "not-found": { title: "There is no site at that address", message: "We asked for the address of this name and got no answer.", next: ["Check the spelling, and the ending: .com, .in, .org.", "A new domain can take a few hours before everyone can find it."] },
  refused: { title: "The site hung up", message: "The server is there, but it refused our connection.", next: ["Open the site in your browser. If it works there, the server may turn away checkers.", "Try again in a few minutes."] },
  timeout: { title: "The site took too long", message: "We waited for the first answer and then gave up.", next: ["Try again. The server may have been asleep.", "If it happens every time, your visitors are waiting too: look at the hosting plan first."] },
  certificate: { title: "The site's certificate has a problem", message: "Browsers show a warning before this page, and we stop there as well.", next: [] },
  "too-many-redirects": { title: "The site sends us around in circles", message: "Every address we were sent to led to another one.", next: ["Look for two rules that undo each other, for example one that adds www and one that removes it.", "Some sites do this when cookies are off."] },
  network: { title: "The connection broke", message: "Something went wrong on the way to the site.", next: ["Try again in a moment.", "If it keeps happening, open the site in your browser to see if it works there."] },
};

export function fetchFailure(error: SafeFetchError): Failure {
  const base = NEXT_SAFE[error.code];
  if (error.code === "certificate") {
    const known = CERTIFICATES.find(([pattern]) => pattern.test(error.detail ?? ""));
    return { code: "certificate", ...base, message: `${known?.[1] ?? "We could not verify the certificate."} ${base.message}`, next: [known?.[2] ?? "Test the certificate at ssllabs.com to see what is wrong."], detail: error.detail };
  }
  return { code: error.code, ...base, detail: error.detail };
}

const CHALLENGES: [string, RegExp][] = [
  ["Cloudflare", /just a moment\.\.\.|attention required! \| cloudflare|cf-browser-verification|challenge-platform\/h\/[a-z]\/orchestrate|_cf_chl_opt/i],
  ["Akamai", /<title>access denied<\/title>[\s\S]{0,400}reference\s*(&#32;)?(&#35;|#)/i],
  ["Imperva", /_incapsula_resource|incapsula incident id|pardon our interruption/i],
  ["DataDome", /captcha-delivery\.com|geo\.captcha/i],
  ["HUMAN", /px-captcha|perimeterx/i],
  ["AWS WAF", /awswaf\.com|aws-waf-token|gokuProps/],
  ["Vercel", /vercel security checkpoint/i],
  ["", /(enable javascript and cookies to continue|verify (that )?you are (a )?human|are you a robot\??|unusual traffic from your)/i],
];

/** Finds out whether an answer is a real page or a doorman. */
export function doorman(response: Pick<SafeResponse, "status" | "headers">, html: string): { by: string } | null {
  const { status, headers } = response;
  if (headers["cf-mitigated"] === "challenge") return { by: "Cloudflare" };
  if (headers["x-amzn-waf-action"]) return { by: "AWS WAF" };
  // Large pages can mention these words in an article, so only small ones count.
  if (html.length < 60_000 || status >= 400) {
    const found = CHALLENGES.find(([, pattern]) => pattern.test(html.slice(0, 200_000)));
    if (found && (status !== 200 || html.length < 25_000)) return { by: found[0] };
  }
  return [403, 405, 406, 429, 999].includes(status) ? { by: "" } : null;
}

const TYPES: [RegExp, string][] = [
  [/pdf/, "a PDF"],
  [/^image\//, "a picture"],
  [/^video\//, "a video"],
  [/^audio\//, "a sound file"],
  [/json/, "data for programs (JSON)"],
  [/(rss|atom|xml)/, "a feed or another XML file"],
  [/(zip|octet-stream|msword|officedocument|gzip)/, "a file to download"],
  [/^text\/(plain|csv|markdown)/, "plain text"],
];

/** Checks an answer before the survey starts. Returns null when it is a page we can measure. */
export function answerFailure(response: SafeResponse, html: string): Failure | null {
  const url = new URL(response.url);
  const home = url.pathname !== "/" ? `${url.origin}/` : undefined;
  const type = (response.headers["content-type"] ?? "").toLowerCase();

  if (response.status === 401) {
    return { code: "needs-login", title: "The page is behind a password", message: "The site asked us to sign in, and we cannot do that.", next: ["Check a page that everyone can open.", "For a test site, switch the password off for a minute."] };
  }
  const guard = doorman(response, html);
  if (guard) {
    return {
      code: "turned-away",
      title: "This site turned us away",
      message: `${guard.by ? `${guard.by} guards this site and` : "The site"} does not let automated visitors in. That is its right, and it says nothing about the quality of the site.`,
      next: ["If this is your site, allow the visitor named \"Plumbline\" in your firewall or bot settings, then check again.", "Google's test below uses a real browser and may still get in."],
      detail: `Status ${response.status}`,
      speedMayWork: true,
    };
  }
  if (response.status >= 400) {
    const gone = response.status === 404 || response.status === 410;
    return {
      code: "error-page",
      title: gone ? "That page does not exist" : "The site answered with an error",
      message: gone ? `${url.hostname} is there, but it has no page at this address.` : `The server of ${url.hostname} answered with error ${response.status}. Visitors see the same.`,
      next: gone ? ["Check the part after the domain name.", ...(home ? ["Or check the home page."] : [])] : ["Try again in a few minutes.", "If it is your site, the error log of the server will tell you more."],
      detail: `Status ${response.status} ${response.statusText}`.trim(),
      tryInstead: gone ? home : undefined,
    };
  }
  const looksLikeHtml = /<(!doctype html|html|head|body|title|meta|div|p|h1)\b/i.test(html.slice(0, 5000));
  if (type && !/html/.test(type) && !(looksLikeHtml && /^(text\/plain|application\/octet-stream)?$/.test(type.split(";")[0]))) {
    const name = TYPES.find(([pattern]) => pattern.test(type))?.[1] ?? "not a web page";
    return { code: "not-html", title: `That address is ${name}`, message: "Plumbline measures web pages, so there is nothing to draw here.", next: ["Check the page that links to it instead."], detail: type, tryInstead: home };
  }
  if (!html.trim()) {
    return { code: "empty", title: "The page is empty", message: "The site answered, but it sent nothing at all.", next: ["Open the page in your browser. If it is blank there too, look at the last thing that changed.", "A crash before the first line of output is the usual cause."] };
  }
  return null;
}

export const ROBOTS_NO: Failure = {
  code: "robots-no",
  title: "This site asked us to stay out",
  message: "Its robots.txt has a rule for Plumbline by name, and we follow it.",
  next: ["If this is your site, remove that rule and check again."],
};

export const rateLimited = (seconds: number): Failure => ({
  code: "rate-limited",
  title: "That was a lot of checks",
  message: `To keep this free for everyone, there is a limit per visitor. You can go on in ${seconds < 90 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`}.`,
  next: ["Need more? The code is open source, and your own copy has no limit."],
});

export const OUR_FAULT: Failure = {
  code: "server",
  title: "Something broke on our side",
  message: "The check stopped, and it is not your fault.",
  next: ["Try once more.", "If it happens again, please report it with the address you checked."],
};

export const NOT_FROM_HERE: Failure = {
  code: "server",
  title: "This only works from Plumbline itself",
  message: "Another website sent this request, so we did not run it.",
  next: ["Open Plumbline and type the address there."],
};
