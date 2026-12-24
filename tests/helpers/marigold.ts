import { readFileSync } from "node:fs";
import path from "node:path";
import { fakeWeb, jpeg, type FakeAnswer } from "./web";

const fixture = (name: string) => readFileSync(path.resolve(import.meta.dirname, "../fixtures", name), "utf8");
const home = "https://marigoldbakery.example";
const picture = (width: number, height: number, size: number): FakeAnswer => ({ body: jpeg(width, height), size, headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=2592000" } });
const kept = { "content-encoding": "gzip", "cache-control": "public, max-age=2592000" };
const css = { "content-type": "text/css", ...kept };
const js = { "content-type": "text/javascript", ...kept };
const page = { body: "<!doctype html><title>Marigold</title><h1>Marigold</h1>" };

/** The bakery that never was: a small, typical site with typical problems. The sample report is made from it. */
export const marigold: Record<string, FakeAnswer> = {
  [`${home}/`]: { body: fixture("marigold.html"), waitMs: 640, headers: { server: "Apache", "x-powered-by": "PHP/7.4.33", "content-encoding": "gzip", "strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff" } },
  [`${home}/css/style.css`]: { body: fixture("marigold.css"), headers: css },
  [`${home}/js/jquery-1.12.4.min.js`]: { body: "/*! jQuery v1.12.4 */", size: 33_800, headers: js },
  [`${home}/js/slider.js`]: { body: "/* slider */", size: 8_200, headers: js },
  [`${home}/images/shop-front.jpg`]: picture(4800, 2160, 2_640_000),
  [`${home}/images/cardamom-buns.jpg`]: picture(1200, 1200, 312_000),
  [`${home}/images/masala-sourdough.jpg`]: picture(1200, 1200, 298_000),
  [`${home}/images/mango-cheesecake.jpg`]: picture(1200, 1200, 274_000),
  [`${home}/images/saffron-rusk.jpg`]: picture(1200, 1200, 256_000),
  [`${home}/images/wedding-cake.jpg`]: picture(1800, 2200, 684_000),
  [`${home}/robots.txt`]: { body: "User-agent: *\nDisallow: /admin/\n", headers: { "content-type": "text/plain" } },
  [`${home}/sitemap.xml`]: { body: `<urlset><url><loc>${home}/</loc></url></urlset>`, headers: { "content-type": "application/xml" } },
  [`${home}/favicon.ico`]: { body: "icon", headers: { "content-type": "image/x-icon" } },
  "http://marigoldbakery.example/": { redirects: { to: `${home}/` } },
  "https://www.marigoldbakery.example/": { redirects: { to: `${home}/` } },
  [`${home}/menu.html`]: page,
  [`${home}/cakes.html`]: page,
  [`${home}/visit.html`]: page,
  [`${home}/story.html`]: page,
  [`${home}/contact.html`]: page,
  [`${home}/order.html`]: page,
  [`${home}/jobs.html`]: { redirects: { to: `${home}/contact.html` } },
  "http://maps.example.com/marigold": page,
};

export const marigoldWeb = () => fakeWeb(marigold);
export const probe = async () => ({ protocol: "h2", version: "TLSv1.3", validFrom: Date.now() - 20 * 86_400_000, validTo: Date.now() + 69.5 * 86_400_000, issuer: "Let's Encrypt" });
