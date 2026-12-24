/** Reads the type and size of an image from its first few kilobytes, without a library. */
export interface ImageInfo {
  type: "png" | "jpeg" | "gif" | "webp" | "avif" | "svg" | "ico" | "bmp";
  width?: number;
  height?: number;
}

function jpegSize(data: Buffer): Pick<ImageInfo, "width" | "height"> {
  let at = 2;
  while (at + 9 < data.length) {
    if (data[at] !== 0xff) return {};
    const marker = data[at + 1];
    if (marker === 0xff) {
      at++;
      continue;
    }
    // The size is in a "start of frame" block. C4, C8 and CC look similar but mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    at += 2 + data.readUInt16BE(at + 2);
  }
  return {};
}

function webpSize(data: Buffer): Pick<ImageInfo, "width" | "height"> {
  const format = data.toString("latin1", 12, 16);
  if (format === "VP8X" && data.length >= 30) return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
  if (format === "VP8 " && data.length >= 30) return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  if (format === "VP8L" && data.length >= 25) {
    const bits = data.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  return {};
}

function svgSize(text: string): Pick<ImageInfo, "width" | "height"> {
  const tag = text.match(/<svg[^>]*>/i)?.[0] ?? "";
  const box = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  const attribute = (name: string) => Number(tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`, "i"))?.[1]);
  const width = attribute("width") || Number(box?.[1]);
  const height = attribute("height") || Number(box?.[2]);
  return width && height ? { width, height } : {};
}

export function readImageInfo(data: Buffer): ImageInfo | null {
  if (data.length < 12) return null;
  const head = data.toString("latin1", 0, 12);
  if (head.startsWith("\x89PNG")) return data.length >= 24 ? { type: "png", width: data.readUInt32BE(16), height: data.readUInt32BE(20) } : { type: "png" };
  if (data[0] === 0xff && data[1] === 0xd8) return { type: "jpeg", ...jpegSize(data) };
  if (head.startsWith("GIF8")) return { type: "gif", width: data.readUInt16LE(6), height: data.readUInt16LE(8) };
  if (head.startsWith("RIFF") && head.endsWith("WEBP")) return { type: "webp", ...webpSize(data) };
  if (head.slice(4, 8) === "ftyp" && /avif|avis|mif1/.test(data.toString("latin1", 8, 32))) {
    const at = data.indexOf("ispe", 0, "latin1");
    return at > 0 && at + 16 <= data.length ? { type: "avif", width: data.readUInt32BE(at + 8), height: data.readUInt32BE(at + 12) } : { type: "avif" };
  }
  if (head.startsWith("\0\0\x01\0")) return { type: "ico", width: data[6] || 256, height: data[7] || 256 };
  if (head.startsWith("BM") && data.length >= 26) return { type: "bmp", width: data.readInt32LE(18), height: Math.abs(data.readInt32LE(22)) };
  const text = data.toString("utf8", 0, Math.min(data.length, 4096));
  return /^\s*(<\?xml|<!--|<!doctype svg|<svg)/i.test(text) && /<svg/i.test(text) ? { type: "svg", ...svgSize(text) } : null;
}
