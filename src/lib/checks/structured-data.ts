import { collapse, shorten, type HtmlPage } from "@/lib/html/page";

/** Details that Google asks for before it shows a rich result. Types without such a list are left out on purpose. */
const REQUIRED: Record<string, string[]> = {
  BreadcrumbList: ["itemListElement"],
  Event: ["name", "startDate", "location"],
  FAQPage: ["mainEntity"],
  JobPosting: ["title", "description", "datePosted", "hiringOrganization"],
  LocalBusiness: ["name", "address"],
  Product: ["name"],
  Recipe: ["name", "image"],
  VideoObject: ["name", "thumbnailUrl", "uploadDate"],
};

export interface StructuredData {
  /** Number of JSON-LD blocks on the page. */
  blocks: number;
  types: string[];
  errors: { line: number; message: string; near: string }[];
  gaps: { line: number; type: string; missing: string[] }[];
}

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && !Array.isArray(value);

/** The items at the top of a block, or inside its @graph list. */
function topNodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(topNodes);
  if (!isNode(value)) return [];
  return Array.isArray(value["@graph"]) ? value["@graph"].filter(isNode) : [value];
}

const typesOf = (node: Node) => [node["@type"]].flat().filter((type): type is string => typeof type === "string").map((type) => type.replace(/^https?:\/\/schema\.org\//, ""));

function explain(error: unknown, text: string): { message: string; near: string } {
  const raw = error instanceof Error ? error.message : "";
  const position = Number(raw.match(/position (\d+)/)?.[1]);
  const at = Number.isFinite(position) ? position : text.length;
  const near = collapse(text.slice(Math.max(0, at - 50), at + 30));
  const what = /unexpected end|unterminated/i.test(raw)
    ? "The block ends too early"
    : /control character/i.test(raw)
      ? "A line break inside a text must be written as \\n"
      : /double-quoted property name/i.test(raw)
        ? "A name in quotes was expected here, often after an extra comma"
        : /after (property value|array element)/i.test(raw)
          ? "A comma or a closing bracket is missing here"
          : "There is a character here that JSON does not allow";
  return { message: what, near: near || shorten(collapse(text), 80) };
}

export function readStructuredData(page: HtmlPage): StructuredData {
  const result: StructuredData = { blocks: 0, types: [], errors: [], gaps: [] };
  for (const el of page.tags("script")) {
    if (!/^application\/ld\+json/i.test((el.attrs.get("type") ?? "").trim())) continue;
    // Old themes wrap the JSON in comments to hide it from very old browsers. Search engines accept that.
    const text = el.children
      .filter((child) => typeof child === "string")
      .join("")
      .replace(/^\s*(\/\/\s*)?(<!--|<!\[CDATA\[)/, "")
      .replace(/(\/\/\s*)?(-->|\]\]>)\s*$/, "")
      .trim();
    if (!text) continue;
    result.blocks++;
    try {
      for (const node of topNodes(JSON.parse(text))) {
        for (const type of typesOf(node)) {
          result.types.push(type);
          const missing = (REQUIRED[type] ?? []).filter((name) => node[name] === undefined || node[name] === null || node[name] === "");
          if (type === "Product" && !["offers", "review", "aggregateRating"].some((name) => name in node)) missing.push("offers, review or aggregateRating");
          if (missing.length) result.gaps.push({ line: el.line, type, missing });
        }
      }
    } catch (error) {
      result.errors.push({ line: el.line, ...explain(error, text) });
    }
  }
  // The older way: details written into the tags of the page itself.
  for (const el of page.elements) {
    const type = el.attrs.get("itemtype") ?? el.attrs.get("typeof");
    if (type) result.types.push(type.trim().replace(/^https?:\/\/schema\.org\//, ""));
  }
  result.types = [...new Set(result.types)];
  return result;
}
