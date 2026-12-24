import { closest, isHidden, type El } from "@/lib/html/page";
import type { Facts, MeasuredFile } from "@/lib/survey/facts";
import { fileName, has, listEvidence, pass, problem, skip, tagEvidence, type Check } from "./helpers";
import { bytesText, count } from "@/lib/numbers";

const known = (files: MeasuredFile[]) => files.filter((file) => file.bytes !== null && file.status < 400);
const total = (files: MeasuredFile[]) => known(files).reduce((sum, file) => sum + (file.bytes ?? 0), 0);
const ofKind = (facts: Facts, kind: MeasuredFile["kind"]) => facts.files.filter((file) => file.kind === kind);
const biggest = (files: MeasuredFile[]) => [...known(files)].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));

/** Content delivery networks that serve public files. Site owners cannot change their caching or compression. */
function yours(facts: Facts, files: MeasuredFile[]): MeasuredFile[] {
  return files.filter((file) => file.internal && file.status < 400);
}

function maxAge(headers: Record<string, string>): number {
  const value = headers["cache-control"] ?? "";
  if (/no-store|no-cache/i.test(value)) return 0;
  const age = value.match(/(?:s-maxage|max-age)\s*=\s*(\d+)/i)?.[1];
  if (age) return Number(value.match(/(?:^|[,\s])max-age\s*=\s*(\d+)/i)?.[1] ?? age);
  const expires = Date.parse(headers.expires ?? "");
  const sent = Date.parse(headers.date ?? "");
  return Number.isFinite(expires) && Number.isFinite(sent) ? Math.max(0, (expires - sent) / 1000) : -1;
}

function ageWords(seconds: number): string {
  if (seconds < 0) return "no caching rule";
  if (seconds === 0) return "asked for again on every visit";
  if (seconds < 3600) return `kept ${count(Math.ceil(seconds / 60), "minute")}`;
  if (seconds < 86_400 * 2) return `kept ${count(Math.round(seconds / 3600), "hour")}`;
  return `kept ${count(Math.round(seconds / 86_400), "day")}`;
}

const isLazy = (el: El) => el.attrs.get("loading") === "lazy" || [...el.attrs.keys()].some((name) => /^data-(src|srcset|lazy|original|bg)/.test(name)) || /\blazy/i.test(el.attrs.get("class") ?? "");
/** Icons are too small to matter, whatever the page does with them. */
const isIcon = (el: El) => (Number(el.attrs.get("width")) || 999) <= 64 || /\.svg(\?|$)/i.test(el.attrs.get("src") ?? "") || (el.attrs.get("src") ?? "").startsWith("data:");
const shownImages = ({ page }: Facts) => page.tags("img").filter((el) => !isHidden(el) && !["0", "1"].includes(el.attrs.get("width") ?? ""));

export const speedChecks: Check[] = [
  {
    id: "waiting",
    area: "speed",
    severity: "medium",
    passes: "The server answers quickly",
    why: "Nothing can appear before the server sends its first byte. Google calls anything under 0.8 seconds good.",
    run({ waitMs }) {
      const seconds = (waitMs / 1000).toFixed(1);
      if (waitMs <= 800) return pass(`${Math.round(waitMs)} ms`);
      return problem({
        title: `The server takes ${seconds} seconds to start answering`,
        severity: waitMs > 2000 ? "medium" : "low",
        evidence: [{ text: `${Math.round(waitMs).toLocaleString("en-US")} ms until the first byte` }],
        fix: "Cache the finished page, or use hosting with a content delivery network. On WordPress, a caching plugin is usually the quickest win.",
        doubt: "We measured once, from our own server. Run the check again to see if it stays slow.",
        pin: "server",
      });
    },
  },
  {
    id: "compression",
    area: "speed",
    severity: "medium",
    passes: "Text is sent compressed",
    why: "Compressed HTML, CSS and JavaScript is often a quarter of the size, and every browser can unpack it.",
    run(facts) {
      const plain = yours(facts, [...ofKind(facts, "style"), ...ofKind(facts, "script")]).filter((file) => !file.headers["content-encoding"] && (file.bytes ?? 0) > 5000);
      const pageIsPlain = !facts.headers["content-encoding"] && facts.bytes > 2000;
      if (!pageIsPlain && !plain.length) return pass(facts.headers["content-encoding"]);
      const evidence = [...(pageIsPlain ? [{ text: "The page itself", note: bytesText(facts.bytes) }] : []), ...listEvidence(biggest(plain), (file) => ({ text: fileName(file.url), note: bytesText(file.bytes ?? 0) }))].slice(0, 5);
      return problem({
        title: pageIsPlain ? "The page is sent without compression" : `${count(plain.length, "file")} ${plain.length === 1 ? "is" : "are"} sent without compression`,
        severity: (pageIsPlain ? facts.bytes : 0) + total(plain) > 60_000 ? "medium" : "low",
        evidence,
        count: plain.length + (pageIsPlain ? 1 : 0),
        fix: "Turn on Brotli or gzip in your hosting settings. On Apache, the lines below in .htaccess do it.",
        snippet: { language: "text", code: "AddOutputFilterByType DEFLATE text/html text/css application/javascript application/json image/svg+xml" },
        pin: "server",
      });
    },
  },
  {
    id: "protocol",
    area: "speed",
    severity: "low",
    passes: "The server speaks HTTP/2 or newer",
    why: "HTTP/2 sends many files over one connection. The old version makes them wait in line.",
    run({ site, headers, url }) {
      if (url.protocol === "http:") return skip("HTTP/2 needs HTTPS first.");
      if (!site.tls) return skip("We could not ask the server.");
      if (site.tls.protocol === "h2" || /h3/.test(headers["alt-svc"] ?? "")) return pass(/h3/.test(headers["alt-svc"] ?? "") ? "HTTP/2 and HTTP/3" : "HTTP/2");
      return problem({
        title: "The server only speaks HTTP/1.1",
        evidence: [{ text: "We offered HTTP/2 and the server chose HTTP/1.1." }],
        fix: "Turn on HTTP/2 in your hosting panel. Most hosts have it, and Cloudflare adds it for free.",
        pin: "server",
      });
    },
  },
  {
    id: "html-size",
    area: "speed",
    severity: "medium",
    passes: "The HTML is a sensible size",
    why: "The browser has to download and read all of it before the page is complete. Many pages need less than 150 kB before compression.",
    run({ bytes, truncated, page }) {
      const isLonger = truncated && !page.isCut;
      if (bytes <= 500_000 && !isLonger) return pass(bytesText(bytes));
      return problem({
        title: isLonger ? `The HTML is larger than ${bytesText(bytes)}` : `The HTML alone is ${bytesText(bytes)}`,
        severity: isLonger || bytes > 1_500_000 ? "medium" : "low",
        evidence: [{ text: isLonger ? `We stopped reading at ${bytesText(bytes)}, so this survey covers only the first part.` : `${bytes.toLocaleString("en-US")} bytes of HTML` }],
        fix: "Look for pictures, data or styles written straight into the page, and for long lists that could be split over several pages.",
        pin: "files",
      });
    },
  },
  {
    id: "inline-images",
    area: "speed",
    severity: "low",
    passes: "Pictures are not packed into the HTML",
    why: "A picture written into the page as text is a third larger, cannot be cached and holds up everything after it.",
    run({ page }) {
      const heavy = page.elements.filter((el) => {
        const value = el.attrs.get("src") ?? el.attrs.get("href") ?? "";
        return value.startsWith("data:") && value.length > 20_000;
      });
      if (!heavy.length) return pass();
      const size = heavy.reduce((sum, el) => sum + (el.attrs.get("src") ?? el.attrs.get("href") ?? "").length, 0);
      return problem({
        title: `${count(heavy.length, "picture")} ${heavy.length === 1 ? "is" : "are"} written into the HTML`,
        evidence: heavy.slice(0, 4).map((el) => ({ text: page.source(el, 90), code: true, line: el.line, note: bytesText((el.attrs.get("src") ?? el.attrs.get("href") ?? "").length) })),
        count: heavy.length,
        severity: size > 200_000 ? "medium" : "low",
        fix: "Save each one as a file and link to it.",
        at: heavy[0],
      });
    },
  },
  {
    id: "blocking-scripts",
    area: "speed",
    severity: "medium",
    passes: "Scripts do not hold up the page",
    why: "A plain script in the head stops the browser: no text appears until the script has been downloaded and run.",
    run({ page }) {
      const blocking = page.tags("script").filter((el) => el.attrs.has("src") && closest(el, (item) => item.tag === "head") && !["async", "defer", "nomodule"].some((name) => el.attrs.has(name)) && !/^(module|application\/|text\/template|speculationrules)/i.test(el.attrs.get("type") ?? ""));
      if (!blocking.length) return pass();
      return problem({
        title: `${count(blocking.length, "script")} in the head ${blocking.length === 1 ? "holds" : "hold"} up the page`,
        severity: blocking.length >= 3 ? "medium" : "low",
        evidence: tagEvidence(page, blocking),
        count: blocking.length,
        fix: "Add defer, so the script loads in the background and runs when the page is ready. Test afterwards: a few old scripts depend on running early.",
        snippet: { language: "html", code: page.source(blocking[0], 200).replace(/<script\s/i, "<script defer ") + "</script>" },
        pin: "head",
      });
    },
  },
  {
    id: "many-styles",
    area: "speed",
    severity: "low",
    passes: "Few style sheets hold up the page",
    why: "The browser waits for every style sheet in the head before it shows anything.",
    run({ page }) {
      const sheets = page.links("stylesheet").filter((el) => closest(el, (item) => item.tag === "head") && !/^print$/i.test(el.attrs.get("media") ?? "") && !el.attrs.has("disabled"));
      if (sheets.length <= 8) return pass(count(sheets.length, "style sheet"));
      return problem({
        title: `${sheets.length} style sheets have to load first`,
        severity: sheets.length > 20 ? "medium" : "low",
        evidence: tagEvidence(page, sheets),
        count: sheets.length,
        fix: "Join them into one or two files. Many plugins that each bring their own style sheet are the usual cause: remove the ones you do not use.",
        pin: "head",
      });
    },
  },
  {
    id: "caching",
    area: "speed",
    severity: "medium",
    passes: "Browsers may keep files for the next visit",
    why: "Pictures, styles and scripts rarely change. If the browser may keep them, the second page opens almost at once.",
    run(facts) {
      const mine = yours(facts, facts.files.filter((file) => file.kind !== "page"));
      if (!mine.length) return skip("There were no files of your own to measure.");
      const short = mine.filter((file) => maxAge(file.headers) < 86_400);
      const hardly = mine.filter((file) => maxAge(file.headers) < 3600);
      if (short.length <= mine.length * 0.25) return pass(`${mine.length - short.length} of ${mine.length} files`);
      return problem({
        title: `${short.length} of ${count(mine.length, "file")} ${has(short.length)} no long caching time`,
        severity: hardly.length > mine.length * 0.6 && total(hardly) > 100_000 ? "medium" : "low",
        evidence: listEvidence(biggest(short).length ? biggest(short) : short, (file) => ({ text: fileName(file.url), note: `${ageWords(maxAge(file.headers))}${file.bytes ? `, ${bytesText(file.bytes)}` : ""}` })),
        count: short.length,
        fix: "Let the server send a long caching time for pictures, fonts, styles and scripts. If a file changes, give it a new name.",
        snippet: { language: "http", code: "Cache-Control: public, max-age=31536000, immutable" },
        pin: "files",
      });
    },
  },
  {
    id: "script-weight",
    area: "speed",
    severity: "medium",
    passes: "The JavaScript is light",
    why: "The browser has to download, read and run all of it. A cheap phone needs several times longer for that than your computer.",
    run(facts) {
      const scripts = ofKind(facts, "script");
      if (!known(scripts).length) return pass("No script files.");
      const size = total(scripts);
      if (size <= 500_000) return pass(`${bytesText(size)} in ${count(known(scripts).length, "file")}`);
      return problem({
        title: `The page loads at least ${bytesText(size)} of JavaScript`,
        severity: size > 1_000_000 ? "high" : "medium",
        evidence: listEvidence(biggest(scripts), (file) => ({ text: file.internal ? fileName(file.url) : file.url.hostname + fileName(file.url), note: bytesText(file.bytes ?? 0) })),
        count: known(scripts).length,
        fix: "Remove scripts nobody uses any more, such as old trackers, chat boxes and sliders. Load the rest only on the pages that need them.",
        pin: "files",
      });
    },
  },
  {
    id: "heavy-images",
    area: "speed",
    severity: "medium",
    passes: "No picture is too heavy",
    why: "Pictures are usually the heaviest part of a page. One photo straight from a camera can weigh more than everything else together.",
    run(facts) {
      const images = ofKind(facts, "image");
      const heavy = biggest(images).filter((file) => (file.bytes ?? 0) > 300_000);
      if (!heavy.length) return images.length ? pass(`${count(known(images).length, "picture")}, ${bytesText(total(images))}`) : pass("There are no pictures.");
      return problem({
        title: `${count(heavy.length, "picture")} ${heavy.length === 1 ? "weighs" : "weigh"} more than 300 kB`,
        severity: (heavy[0].bytes ?? 0) > 1_000_000 || heavy.length > 4 ? "high" : "medium",
        evidence: listEvidence(heavy, (file) => ({ text: file.internal ? fileName(file.url) : file.url.hostname + fileName(file.url), note: `${bytesText(file.bytes ?? 0)}${file.image?.width ? `, ${file.image.width} by ${file.image.height} pixels` : ""}` })),
        count: heavy.length,
        fix: "Save them no wider than they are shown (1600 pixels is plenty for a full-width photo) as WebP or AVIF. The free tool squoosh.app does it in the browser.",
        at: heavy.find((file) => file.el)?.el ?? undefined,
      });
    },
  },
  {
    id: "image-format",
    area: "speed",
    severity: "low",
    passes: "Pictures use a modern format",
    why: "WebP and AVIF look the same at about two thirds of the size, and every current browser shows them.",
    run(facts) {
      const old = biggest(ofKind(facts, "image")).filter((file) => (file.bytes ?? 0) > 60_000 && ["png", "jpeg", "gif", "bmp"].includes(file.image?.type ?? "") && !(file.el && closest(file.el, (item) => item.tag === "picture")));
      if (!old.length) return pass();
      const size = total(old);
      return problem({
        title: `${count(old.length, "picture")} could be about a third smaller in a modern format`,
        evidence: listEvidence(old, (file) => ({ text: file.internal ? fileName(file.url) : file.url.hostname + fileName(file.url), note: `${file.image?.type.toUpperCase()}, ${bytesText(file.bytes ?? 0)}` })),
        count: old.length,
        fix: `Convert them to WebP. For these pictures that saves roughly ${bytesText(size * 0.3)}. This is an estimate.`,
        snippet: { language: "html", code: '<picture>\n  <source srcset="/photo.webp" type="image/webp">\n  <img src="/photo.jpg" alt="[What the picture shows]" width="1200" height="800">\n</picture>' },
        at: old.find((file) => file.el)?.el ?? undefined,
      });
    },
  },
  {
    id: "lazy-images",
    area: "speed",
    severity: "low",
    passes: "Pictures further down wait until they are needed",
    why: "Without lazy loading, a phone downloads every picture on the page, also the ones nobody scrolls to.",
    run(facts) {
      const images = shownImages(facts).filter((el) => !isIcon(el));
      const eager = images.slice(4).filter((el) => !isLazy(el));
      if (images.length <= 8 || eager.length <= images.length * 0.3) return pass(images.length > 8 ? undefined : "There are only a few pictures.");
      return problem({
        title: `${count(eager.length, "picture")} further down the page ${eager.length === 1 ? "loads" : "load"} at once`,
        severity: eager.length > 20 ? "medium" : "low",
        evidence: tagEvidence(facts.page, eager),
        count: eager.length,
        fix: "Add loading=\"lazy\" to every picture that is not visible at first. Leave it off for the picture at the top.",
        snippet: { language: "html", code: facts.page.source(eager[0], 200).replace(/<img\s/i, '<img loading="lazy" ') },
        at: eager[0],
      });
    },
  },
  {
    id: "image-size-given",
    area: "speed",
    severity: "low",
    passes: "Pictures reserve their space",
    why: "When the browser does not know the shape of a picture, the text jumps down as it loads. People then tap the wrong thing.",
    run(facts) {
      const images = shownImages(facts);
      const missing = images.filter((el) => !(el.attrs.has("width") && el.attrs.has("height")) && !/aspect-ratio|height\s*:/i.test(el.attrs.get("style") ?? "") && el.attrs.get("data-nimg") !== "fill");
      if (!images.length || missing.length <= images.length * 0.2) return pass(images.length ? undefined : "There are no pictures.");
      return problem({
        title: `${count(missing.length, "picture")} ${missing.length === 1 ? "does" : "do"} not say how large ${missing.length === 1 ? "it is" : "they are"}`,
        evidence: tagEvidence(facts.page, missing),
        count: missing.length,
        fix: "Write the real width and height of the file into the tag. CSS can still change the size on screen.",
        snippet: { language: "html", code: facts.page.source(missing[0], 200).replace(/<img\s/i, '<img width="[1200]" height="[800]" ') },
        doubt: "Your CSS may already set the shape. If nothing jumps while the page loads, ignore this.",
        at: missing[0],
      });
    },
  },
  {
    id: "requests",
    area: "speed",
    severity: "low",
    passes: "The page asks for a modest number of files",
    why: "Every file is a trip to a server and back. On a phone with a weak signal, each trip is slow.",
    run(facts) {
      const { page } = facts;
      const amount = page.tags("script").filter((el) => el.attrs.has("src")).length + page.links("stylesheet").length + shownImages(facts).filter((el) => !isLazy(el)).length + page.tags("iframe").filter((el) => el.attrs.get("loading") !== "lazy").length;
      if (amount <= 70) return pass(`${amount} named in the HTML`);
      return problem({
        title: `The HTML asks for ${amount} files at once`,
        severity: amount > 150 ? "medium" : "low",
        evidence: [{ text: `${page.tags("script").filter((el) => el.attrs.has("src")).length} scripts, ${page.links("stylesheet").length} style sheets, ${shownImages(facts).filter((el) => !isLazy(el)).length} pictures, ${page.tags("iframe").length} frames` }],
        fix: "Remove what you do not need, join small files, and load pictures lazily.",
        pin: "files",
      });
    },
  },
  {
    id: "other-servers",
    area: "speed",
    severity: "low",
    passes: "The page depends on few other companies",
    why: "Each new server costs an extra connection, and any of them can be slow, go down or follow your visitors around.",
    run({ page, url }) {
      const site = url.hostname.replace(/^www\./, "");
      const hosts = new Map<string, number>();
      for (const el of [...page.tags("script", "iframe", "img"), ...page.links("stylesheet")]) {
        const address = URL.parse(el.attrs.get("src") ?? el.attrs.get("href") ?? "", url);
        if (address && /^https?:$/.test(address.protocol) && !address.hostname.endsWith(site)) hosts.set(address.hostname, (hosts.get(address.hostname) ?? 0) + 1);
      }
      if (hosts.size <= 8) return pass(count(hosts.size, "other server"));
      return problem({
        title: `The page loads files from ${hosts.size} other servers`,
        severity: hosts.size > 20 ? "medium" : "low",
        evidence: [...hosts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([host, files]) => ({ text: host, note: count(files, "file") })),
        count: hosts.size,
        fix: "Ask of each one: would anyone miss it? Host fonts and small libraries yourself.",
        pin: "files",
      });
    },
  },
  {
    id: "font-swap",
    area: "speed",
    severity: "low",
    passes: "Text shows while fonts load",
    why: "Without font-display, some browsers keep the text invisible for up to three seconds while the font loads.",
    run({ styles, page }) {
      const google = page.links("stylesheet").filter((el) => /fonts\.googleapis\.com/.test(el.attrs.get("href") ?? "") && !/display=(swap|fallback|optional)/.test(el.attrs.get("href") ?? ""));
      // Icon fonts are left out: showing their letters while they load would look broken.
      const faces = styles.flatMap((sheet) => sheet.fontFaces.map((face) => ({ sheet, face }))).filter(({ face }) => {
        const family = face.find((item) => item.property === "font-family")?.value ?? "";
        return face.some((item) => item.property === "src" && /url\(/i.test(item.value)) && !/icon|awesome|glyph|symbol|dashicon|elementor|emoji/i.test(family) && !face.some((item) => item.property === "font-display" && /swap|fallback|optional/i.test(item.value));
      });
      const names = [...new Set(faces.map(({ face }) => (face.find((item) => item.property === "font-family")?.value ?? "").replace(/["']/g, "")))].filter(Boolean);
      if (!google.length && !names.length) return pass();
      return problem({
        title: "Text can stay invisible while a font loads",
        evidence: google.length ? tagEvidence(page, google) : listEvidence(names, (name) => ({ text: name, note: "Loaded without font-display" })),
        count: google.length || names.length,
        fix: google.length ? "Add &display=swap to the end of the Google Fonts address." : "Add font-display: swap to each @font-face rule.",
        snippet: google.length ? { language: "html", code: page.source(google[0], 260).replace(/(href=["'][^"']+)(["'])/i, "$1&display=swap$2") } : { language: "css", code: `@font-face {\n  font-family: "${names[0]}";\n  font-display: swap;\n  /* … */\n}` },
        pin: "head",
      });
    },
  },
  {
    id: "element-count",
    area: "speed",
    severity: "low",
    passes: "The page has a reasonable number of elements",
    why: "Every element costs memory and work each time something moves. Phones feel it first.",
    run({ page }) {
      const amount = page.elements.length;
      if (amount <= 2500) return pass(`${amount.toLocaleString("en-US")} elements`);
      return problem({
        title: `The page is made of ${amount.toLocaleString("en-US")} elements`,
        severity: amount > 6000 ? "medium" : "low",
        evidence: [{ text: `${amount.toLocaleString("en-US")} elements in the HTML`, note: "Google suggests staying below about 1,400" }],
        fix: "Split long lists over several pages, and remove wrappers that do nothing. Page builders often add five boxes where one is enough.",
        pin: "files",
      });
    },
  },
  {
    id: "missing-files",
    area: "speed",
    severity: "medium",
    passes: "Every file the page asks for exists",
    why: "A missing picture leaves a hole. A missing style sheet or script can break the page.",
    run({ files }) {
      const missing = files.filter((file) => file.status === 404 || file.status === 410);
      if (!missing.length) return pass(count(files.length, "file"));
      const words = { page: "page", style: "style sheet", script: "script", image: "picture", font: "font" };
      return problem({
        title: `${count(missing.length, "file")} ${has(missing.length)} gone missing`,
        severity: missing.filter((file) => file.kind !== "image").length > 1 ? "high" : "medium",
        evidence: listEvidence(missing, (file) => ({ text: file.url.href, line: file.el?.line, note: `${words[file.kind]}, not found (${file.status})` })),
        count: missing.length,
        fix: "Upload the file again or remove the tag that asks for it.",
        at: missing.find((file) => file.el)?.el ?? undefined,
      });
    },
  },
];
