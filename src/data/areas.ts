/**
 * The seven areas a page is measured in. The weights add up to 100 and decide how much each area
 * counts in the overall score. Change them here and the maths on the site changes with them.
 */
export type AreaId = "search" | "access" | "speed" | "safety" | "phone" | "links" | "ai";

export interface Area {
  id: AreaId;
  name: string;
  /** Fits under a fence post on a phone. */
  short: string;
  weight: number;
  /** What this area looks at, in one plain sentence. */
  about: string;
}

export const AREAS: Area[] = [
  { id: "search", name: "Search", short: "Search", weight: 20, about: "Can Google understand this page and show it well: title, description, headings, sitemap, link previews." },
  { id: "access", name: "Access", short: "Access", weight: 20, about: "Can everyone use it: labels, button names, image descriptions, language, zoom." },
  { id: "speed", name: "Speed", short: "Speed", weight: 20, about: "How heavy it is and what holds it back: file sizes, compression, caching, images." },
  { id: "safety", name: "Safety", short: "Safety", weight: 15, about: "Does it protect the people who visit: HTTPS, security headers, cookies, old libraries." },
  { id: "phone", name: "Phone", short: "Phone", weight: 10, about: "Does it work on a small screen: layout width, zoom, the right keyboard for each field." },
  { id: "links", name: "Links", short: "Links", weight: 10, about: "Do the links lead somewhere: up to 40 of them are opened and tested." },
  { id: "ai", name: "AI answers", short: "AI", weight: 5, about: "Can AI search tools read it: crawler rules, and how much text exists before any script runs." },
];

export const areaName = (id: AreaId) => AREAS.find((area) => area.id === id)?.name ?? id;
