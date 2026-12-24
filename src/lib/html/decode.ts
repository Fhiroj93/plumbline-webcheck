/**
 * Turns the bytes of a page into text. Old and non-English sites often use another encoding than
 * UTF-8, and guessing wrong would fill the report with nonsense characters.
 */
export interface DecodedPage {
  text: string;
  encoding: string;
  /** Where the encoding was declared, or "guess" when the page does not say. */
  declared: "mark" | "header" | "meta" | "guess";
}

function decoderFor(label: string | undefined): TextDecoder | null {
  if (!label) return null;
  try {
    return new TextDecoder(label.trim());
  } catch {
    return null;
  }
}

export function decodePage(body: Uint8Array, contentType = ""): DecodedPage {
  const mark = body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf ? "utf-8" : body[0] === 0xff && body[1] === 0xfe ? "utf-16le" : body[0] === 0xfe && body[1] === 0xff ? "utf-16be" : undefined;
  if (mark) return { text: new TextDecoder(mark).decode(body), encoding: mark, declared: "mark" };

  const fromHeader = decoderFor(contentType.match(/charset\s*=\s*["']?([^"';\s]+)/i)?.[1]);
  if (fromHeader) return { text: fromHeader.decode(body), encoding: fromHeader.encoding, declared: "header" };

  // Browsers look for the tag near the start of the file. Reading it as Latin text is safe because tags are plain ASCII.
  const start = new TextDecoder("windows-1252").decode(body.subarray(0, 4096));
  const fromMeta = decoderFor(start.match(/<meta[^>]+charset\s*=\s*["']?([^"'>\s/;]+)/i)?.[1]);
  if (fromMeta) {
    // A page that can be read far enough to find the tag cannot be UTF-16, whatever the tag says.
    const decoder = fromMeta.encoding.startsWith("utf-16") ? new TextDecoder("utf-8") : fromMeta;
    return { text: decoder.decode(body), encoding: decoder.encoding, declared: "meta" };
  }

  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(body), encoding: "utf-8", declared: "guess" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(body), encoding: "windows-1252", declared: "guess" };
  }
}
