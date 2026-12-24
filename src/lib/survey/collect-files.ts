import { parseCss, type StyleSheet } from "@/lib/html/css";
import { closest, isHidden, type El, type HtmlPage } from "@/lib/html/page";
import { readImageInfo } from "@/lib/web/image-size";
import type { SafeResponse } from "@/lib/server/safe-fetch";
import type { MeasuredFile } from "./facts";
import { inTurns, isSameSite, type Fetcher } from "./fetcher";

const LIMITS = { style: 12, script: 24, image: 24, font: 4 };
const TEXT_BYTES = 3_000_000;
/** Enough to read the size of nearly every picture. The server tells us how heavy the whole file is. */
const IMAGE_BYTES = 40_000;

type Wanted = Pick<MeasuredFile, "url" | "kind" | "el" | "internal">;

/** A phone or laptop usually picks a version of about this width when a picture comes in several sizes. */
const LIKELY_WIDTH = 800;

function fromSrcset(value: string | undefined): string | undefined {
  const versions = (value ?? "")
    .split(/,\s+(?=\S)/)
    .map((part) => part.trim().split(/\s+/))
    .filter(([address]) => address)
    .map(([address, size = "1x"]) => ({ address, width: size.endsWith("w") ? parseInt(size, 10) : parseFloat(size) * 1000 }))
    .sort((a, b) => a.width - b.width);
  return (versions.find((version) => version.width >= LIKELY_WIDTH) ?? versions.at(-1))?.address;
}

/** The address a browser would most likely load for a picture. */
export function pictureAddress(page: HtmlPage, el: El): string | undefined {
  const picture = closest(el, (item) => item.tag === "picture");
  const source = picture && page.inside(picture, "source").find((item) => !item.attrs.has("media") || /min-width/.test(item.attrs.get("media") ?? ""));
  const from = (item: El) => fromSrcset(item.attrs.get("srcset") ?? item.attrs.get("data-srcset"));
  const plain = el.attrs.get("src");
  const usable = plain && !plain.startsWith("data:") ? plain : undefined;
  return (source && from(source)) || from(el) || usable || el.attrs.get("data-src") || el.attrs.get("data-lazy-src") || undefined;
}

export function wantedFiles(page: HtmlPage, base: URL): { wanted: Wanted[]; leftOut: number } {
  const seen = new Set<string>();
  const lists: Record<Exclude<MeasuredFile["kind"], "page">, Wanted[]> = { style: [], script: [], image: [], font: [] };
  const add = (kind: keyof typeof lists, el: El, address: string | undefined) => {
    const url = address ? URL.parse(address.trim(), base) : null;
    if (!url || !/^https?:$/.test(url.protocol) || seen.has(url.href)) return;
    seen.add(url.href);
    url.hash = "";
    lists[kind].push({ url, kind, el, internal: isSameSite(url, base) });
  };
  for (const el of page.links("stylesheet")) if (!el.attrs.has("disabled")) add("style", el, el.attrs.get("href"));
  for (const el of page.tags("script")) add("script", el, el.attrs.get("src"));
  for (const el of page.tags("img")) if (!isHidden(el) && !["0", "1"].includes(el.attrs.get("width") ?? "")) add("image", el, pictureAddress(page, el));
  for (const el of page.links("preload")) if (el.attrs.get("as") === "font") add("font", el, el.attrs.get("href"));

  const wanted: Wanted[] = [];
  let leftOut = 0;
  for (const [kind, list] of Object.entries(lists)) {
    const limit = LIMITS[kind as keyof typeof LIMITS];
    // The owner can change their own files, so those are measured first.
    wanted.push(...[...list].sort((a, b) => Number(b.internal) - Number(a.internal)).slice(0, limit));
    leftOut += Math.max(0, list.length - limit);
  }
  return { wanted, leftOut };
}

function sizeOf(response: SafeResponse): number | null {
  if (!response.truncated) return response.transferBytes || response.body.length;
  const stated = Number(response.headers["content-length"]);
  return Number.isFinite(stated) && stated > 0 ? stated : null;
}

export interface CollectedFiles {
  files: MeasuredFile[];
  styles: StyleSheet[];
  allStylesRead: boolean;
  leftOut: number;
}

export async function collectFiles(page: HtmlPage, base: URL, fetch: Fetcher, onProgress: (done: number, total: number) => void): Promise<CollectedFiles> {
  const { wanted, leftOut } = wantedFiles(page, base);
  const files: MeasuredFile[] = [];
  const sheets = new Map<string, StyleSheet>();
  let unreadStyles = Math.max(0, page.links("stylesheet").length - LIMITS.style);
  let done = 0;
  onProgress(0, wanted.length);

  await inTurns(wanted, 8, async (file) => {
    const isImage = file.kind === "image";
    try {
      const response = await fetch(file.url, {
        maxBytes: isImage || file.kind === "font" ? IMAGE_BYTES : TEXT_BYTES,
        timeoutMs: 6000,
        headers: { accept: isImage ? "image/avif,image/webp,image/*,*/*;q=0.8" : "*/*", referer: base.href },
      });
      files.push({ ...file, status: response.status, headers: response.headers, bytes: response.status < 400 ? sizeOf(response) : null, ...(isImage ? { image: readImageInfo(response.body) } : {}) });
      if (file.kind === "style") {
        const isCss = response.status < 400 && !/html/.test(response.headers["content-type"] ?? "");
        if (isCss) sheets.set(file.url.href, parseCss(response.body.toString("utf8"), file.url.pathname.split("/").pop() || file.url.hostname));
        else unreadStyles++;
      }
    } catch {
      // Out of time or refused. The file is simply not part of the measurement.
      if (file.kind === "style") unreadStyles++;
    }
    onProgress(++done, wanted.length);
  });

  // Keep the order of the page, so that results do not depend on which file was fastest.
  const order = new Map(wanted.map((file, index) => [file.url.href, index]));
  files.sort((a, b) => (order.get(a.url.href) ?? 0) - (order.get(b.url.href) ?? 0));
  const inline = page.tags("style").map((el) => parseCss(el.children.filter((child) => typeof child === "string").join(""), `<style>, line ${el.line}`));
  const linked = wanted.map((file) => sheets.get(file.url.href)).filter((sheet) => sheet !== undefined);
  return { files, styles: [...inline, ...linked], allStylesRead: unreadStyles === 0, leftOut };
}
