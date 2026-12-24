import type { HtmlPage } from "./page";

/**
 * A small style sheet reader. It splits CSS into rules without understanding every property, which is
 * all the checks need, and it keeps going after mistakes the way a browser does.
 */
export interface Declaration {
  property: string;
  value: string;
}

export interface CssRule {
  selector: string;
  /** The conditions around the rule, such as "@media (max-width: 600px)". */
  conditions: string[];
  declarations: Declaration[];
  /** Which file the rule came from. */
  source: string;
}

export interface StyleSheet {
  source: string;
  text: string;
  rules: CssRule[];
  fontFaces: Declaration[][];
  imports: string[];
}

const NESTING_AT_RULES = /^@(media|supports|layer|container|scope|starting-style|document|-moz-document)\b/i;

function splitDeclaration(text: string): Declaration | null {
  const colon = text.indexOf(":");
  if (colon < 1) return null;
  const property = text.slice(0, colon).trim().toLowerCase();
  const value = text.slice(colon + 1).trim();
  return /^[-\w]+$/.test(property) && value ? { property, value } : null;
}

export function parseCss(input: string, source: string): StyleSheet {
  const text = input.replace(/\/\*[\s\S]*?(\*\/|$)/g, " ");
  const sheet: StyleSheet = { source, text: input, rules: [], fontFaces: [], imports: [] };
  interface Block {
    prelude: string;
    conditions: string[];
    declarations: Declaration[];
  }
  const stack: Block[] = [];
  let from = 0;

  const addDeclaration = (part: string) => {
    const top = stack[stack.length - 1];
    const trimmed = part.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("@import")) sheet.imports.push(trimmed.replace(/^@import\s+(url\()?["']?/i, "").replace(/["')].*$/, ""));
    else if (top) {
      const declaration = splitDeclaration(trimmed);
      if (declaration) top.declarations.push(declaration);
    }
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\\") i++;
    else if (char === '"' || char === "'") {
      for (i++; i < text.length && text[i] !== char && text[i] !== "\n"; i++) if (text[i] === "\\") i++;
    } else if (char === "(") {
      // A bare url() may contain semicolons, as in data:image/png;base64.
      for (let depth = 1; ++i < text.length && depth > 0; ) {
        if (text[i] === "(") depth++;
        else if (text[i] === ")") depth--;
        if (depth === 0) break;
      }
    } else if (char === ";") {
      addDeclaration(text.slice(from, i));
      from = i + 1;
    } else if (char === "{") {
      const prelude = text.slice(from, i).replace(/\s+/g, " ").trim();
      const parent = stack[stack.length - 1];
      const inherited = parent?.conditions ?? [];
      const isCondition = NESTING_AT_RULES.test(prelude);
      const parentSelector = parent && !parent.prelude.startsWith("@") ? parent.prelude : "";
      stack.push({
        // A nested rule such as "&:hover" belongs to the rule around it.
        prelude: isCondition ? parentSelector : parentSelector && !prelude.startsWith("@") ? prelude.replace(/&/g, parentSelector) : prelude,
        conditions: isCondition ? [...inherited, prelude] : inherited,
        declarations: [],
      });
      from = i + 1;
    } else if (char === "}") {
      addDeclaration(text.slice(from, i));
      from = i + 1;
      const block = stack.pop();
      if (!block?.declarations.length) continue;
      if (/^@font-face/i.test(block.prelude)) sheet.fontFaces.push(block.declarations);
      else if (block.prelude && !block.prelude.startsWith("@")) sheet.rules.push({ selector: block.prelude, conditions: block.conditions, declarations: block.declarations, source });
    }
  }
  return sheet;
}

/** Reads a style="" attribute. */
export function inlineStyle(value: string | undefined): Map<string, string> {
  const style = new Map<string, string>();
  for (const part of (value ?? "").split(";")) {
    const declaration = splitDeclaration(part);
    if (declaration) style.set(declaration.property, declaration.value.replace(/\s*!important$/i, ""));
  }
  return style;
}

/**
 * Tells whether a rule can apply to this page at all. Style sheets are full of rules for other
 * pages, and reporting those would be a false alarm.
 */
export function selectorMatcher(page: HtmlPage): (selector: string) => boolean {
  const classes = new Set<string>();
  const ids = new Set<string>();
  const tags = new Set<string>();
  for (const el of page.elements) {
    tags.add(el.tag);
    const id = el.attrs.get("id");
    if (id) ids.add(id);
    for (const name of (el.attrs.get("class") ?? "").split(/\s+/)) if (name) classes.add(name);
  }
  const unescape = (name: string) => name.replace(/\\(.)/g, "$1");

  return (selector) =>
    selector.split(/,(?![^(]*\))/).some((part) => {
      const plain = part.replace(/:(not|has|is|where)\((?:[^()]|\([^()]*\))*\)/g, "").replace(/\[[^\]]*\]/g, "").replace(/::?[-\w]+(\([^)]*\))?/g, "");
      if (!plain.trim()) return /:root/.test(part);
      const found = plain.match(/([.#]?)((?:\\.|[-\w\u0080-\uffff])+)/g) ?? [];
      return found.every((token) => {
        if (token[0] === ".") return classes.has(unescape(token.slice(1)));
        if (token[0] === "#") return ids.has(unescape(token.slice(1)));
        return tags.has(token.toLowerCase());
      });
    });
}
