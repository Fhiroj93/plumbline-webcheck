import type { AreaId } from "@/data/areas";

/** Everything in this file travels from the server to the browser, so it must be plain JSON. */

export type Severity = "high" | "medium" | "low" | "note";

export interface Evidence {
  /** Taken from the page, a header or a file. Always shown as text, never as HTML. */
  text: string;
  line?: number;
  note?: string;
  /** True when the text is code or a header and should keep its exact form. */
  code?: boolean;
}

export interface Snippet {
  language: "html" | "http" | "css" | "js" | "text" | "json";
  code: string;
}

/** Where on the drawing a finding belongs: a block of the page, its head, its files or its server. */
export type Pin = number | "head" | "files" | "server";

export interface Finding {
  id: string;
  area: AreaId;
  severity: Severity;
  title: string;
  evidence: Evidence[];
  /** How many more places have the same problem but are not listed. */
  more: number;
  why: string;
  fix: string;
  snippet?: Snippet;
  /** Set when the check cannot be certain. Says why. */
  doubt?: string;
  pin?: Pin;
}

export interface PassedCheck {
  id: string;
  area: AreaId;
  text: string;
}

export interface SkippedCheck {
  id: string;
  area: AreaId;
  text: string;
  reason: string;
}

export interface TemplateSign {
  id: string;
  title: string;
  points: number;
  evidence: Evidence[];
  idea: string;
}

export interface TemplateLook {
  /** 0 means no signs, 100 means every common sign at once. */
  score: number;
  signs: TemplateSign[];
  looked: number;
}

export type TechKind =
  | "framework" | "cms" | "shop" | "builder" | "ai-builder" | "hosting" | "analytics" | "ads" | "fonts" | "styling" | "library" | "support" | "payments" | "media" | "consent" | "security" | "monitoring" | "language";

export interface Technology {
  name: string;
  kind: TechKind;
  evidence: string;
  version?: string;
}

export type LinkState = "ok" | "moved" | "broken" | "unsure" | "untested";

export interface TestedLink {
  url: string;
  text: string;
  internal: boolean;
  state: LinkState;
  /** Plain words such as "Not found (404)". */
  answer: string;
  line: number;
}

export interface FileFact {
  url: string;
  kind: "page" | "style" | "script" | "image" | "font";
  bytes: number | null;
  internal: boolean;
}

export interface GridItem {
  /** Width divided by height. Null when the page does not say. Undefined when there is no image. */
  ratio?: number | null;
  heading: string;
  words: number;
}

export type BlockShape =
  | { kind: "nav"; links: number; labels: string[]; brand: string }
  | { kind: "heading"; level: number; text: string }
  | { kind: "text"; words: number[]; total: number }
  | { kind: "image"; ratio: number | null; size: string; alt: "given" | "empty" | "missing" }
  | { kind: "media"; type: "video" | "frame" | "canvas"; ratio: number | null }
  | { kind: "list"; items: number[]; total: number; links: boolean }
  | { kind: "grid"; columns: number; count: number; items: GridItem[] }
  | { kind: "form"; fields: string[]; button: string }
  | { kind: "buttons"; labels: string[] }
  | { kind: "table"; rows: number; columns: number }
  | { kind: "code"; lines: number }
  | { kind: "footer"; columns: number[]; links: number };

export type Block = BlockShape & { id: number; section: number; align?: "center" };

/** What the drawing is made from. Every part comes from the HTML the site sent. */
export interface Outline {
  title: string;
  address: string;
  rightToLeft: boolean;
  blocks: Block[];
  /** Blocks beyond the limit that were left out. */
  dropped: number;
  elements: number;
  words: number;
  links: number;
  images: number;
}

export interface PageSummary {
  /** What the visitor typed, as an address. */
  requested: string;
  /** Where that led. */
  url: string;
  title: string;
  description: string;
  language: string;
  status: number;
  /** Size of the HTML after unpacking, and as sent. */
  bytes: number;
  sentBytes: number;
  waitMs: number;
  totalMs: number;
  server: string;
  protocol: string;
  headerCount: number;
}

export interface AreaScore {
  id: AreaId;
  /** Null when nothing in this area could be checked. */
  score: number | null;
  lost: number;
}

export interface Report {
  version: 1;
  checkedAt: string;
  page: PageSummary;
  outline: Outline;
  findings: Finding[];
  passed: PassedCheck[];
  skipped: SkippedCheck[];
  template: TemplateLook;
  technologies: Technology[];
  links: TestedLink[];
  linkTotal: number;
  files: FileFact[];
  /** Things the visitor should know about how this survey went. */
  notices: string[];
}

export type StepId = "address" | "page" | "headers" | "structure" | "site" | "files" | "links" | "checks";

export type FailureCode =
  | "invalid-url" | "blocked-address" | "not-found" | "refused" | "timeout" | "certificate" | "too-many-redirects" | "network"
  | "turned-away" | "needs-login" | "error-page" | "not-html" | "empty" | "robots-no" | "rate-limited" | "offline" | "server";

export interface Failure {
  code: FailureCode;
  title: string;
  message: string;
  /** What the visitor can do now. */
  next: string[];
  /** A technical detail for people who want it. */
  detail?: string;
  /** An address that is worth trying instead. */
  tryInstead?: string;
  /** Google's real browser may still get in where a checker is turned away. */
  speedMayWork?: boolean;
}

/** One line each in the streamed answer of /api/check. */
export type SurveyEvent =
  | { type: "step"; step: StepId; state: "start" | "done"; detail?: string; ms?: number }
  | { type: "count"; step: "files" | "links"; done: number; total: number }
  | { type: "page"; page: PageSummary }
  | { type: "outline"; outline: Outline }
  | { type: "report"; report: Report }
  | { type: "failed"; failure: Failure };
