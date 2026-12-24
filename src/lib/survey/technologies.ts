import { SIGNATURES, type Signature } from "@/data/technologies";
import { shorten } from "@/lib/html/page";
import type { Facts } from "./facts";
import type { Technology } from "./types";

function addresses({ page, url }: Facts): string[] {
  const found = new Set<string>();
  for (const el of [...page.tags("script", "img", "iframe", "source"), ...page.tags("link")]) {
    for (const name of ["src", "href", "data-src"]) {
      const value = el.attrs.get(name);
      if (value && !value.startsWith("data:")) found.add(URL.parse(value, url)?.href ?? value);
    }
  }
  return [...found];
}

const cookieName = (raw: string) => raw.split("=")[0].trim();

function match(signature: Signature, facts: Facts, files: string[], generators: string[]): Omit<Technology, "name" | "kind"> | null {
  if (signature.generator) {
    for (const text of generators) {
      const found = text.match(signature.generator);
      if (found) return { evidence: `The page says so: ${shorten(text, 60)}`, version: found[1] };
    }
  }
  if (signature.header) {
    const [name, pattern] = signature.header;
    const value = facts.headers[name];
    const found = value?.match(pattern);
    if (found) return { evidence: `Header ${name}: ${shorten(value, 50)}`, version: found[1] };
  }
  if (signature.cookie) {
    const name = facts.cookies.map(cookieName).find((item) => signature.cookie?.test(item));
    if (name) return { evidence: `Cookie named ${name}` };
  }
  if (signature.file) {
    let first: Omit<Technology, "name" | "kind"> | null = null;
    for (const file of files) {
      const found = file.match(signature.file);
      if (!found) continue;
      const result = { evidence: `File ${shorten(file.replace(/^https?:\/\//, "").replace(/\?.*$/, ""), 70)}`, version: found[1] };
      if (found[1]) return result;
      first ??= result;
    }
    if (first) return first;
  }
  const found = signature.html ? facts.html.match(signature.html) : null;
  return found ? { evidence: `In the HTML: ${shorten(found[0].replace(/\s+/g, " "), 60)}`, version: found[1] } : null;
}

export function findTechnologies(facts: Facts): Technology[] {
  const files = addresses(facts);
  const generators = facts.page.metas("generator").map((el) => el.attrs.get("content") ?? "").filter(Boolean);
  return SIGNATURES.flatMap((signature) => {
    const found = match(signature, facts, files, generators);
    return found ? [{ name: signature.name, kind: signature.kind, evidence: found.evidence, ...(found.version ? { version: found.version } : {}) }] : [];
  });
}
