import { AREAS, areaName } from "@/data/areas";
import { site } from "@/config/site";
import { degreesText } from "@/lib/numbers";
import { judge, leanFrom, verdictWords } from "@/lib/survey/score";
import type { Evidence, Finding, Report } from "@/lib/survey/types";

/** The report as Markdown that people can paste into a mail, an issue or a coding assistant. */

export const TEMPLATE_NOTE = "These signs show a common template look. They cannot prove how a site was made.";
export const LIMITS_NOTE = "This is one page as the server sent it, without running its JavaScript. Automated checks find only part of the problems: test with real people too.";

/** Page text can hold anything, also Markdown. A fence that is longer than every run of backticks inside keeps it in place. */
function fence(code: string, language = ""): string {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const mark = "`".repeat(longest + 1);
  return `${mark}${language}\n${code}\n${mark}`;
}

const inline = (text: string) => text.replace(/\s+/g, " ").replace(/([\\`*_[\]<>|])/g, "\\$1");

function evidenceLine({ text, line, note, code }: Evidence): string {
  const where = [line ? `line ${line}` : "", note ? inline(note) : ""].filter(Boolean).join(", ");
  const shown = code ? "`` " + text.replace(/\s+/g, " ").replace(/`{2,}/g, "`") + " ``" : inline(text);
  return `- ${shown}${where ? ` (${where})` : ""}`;
}

export function findingText(finding: Finding, number?: number): string {
  const { title, evidence, more, why, fix, snippet, doubt } = finding;
  return [
    `### ${number ? `${number}. ` : ""}${inline(title)}`,
    `${areaName(finding.area)}. ${why}`,
    evidence.length ? `Seen on the page:\n${evidence.map(evidenceLine).join("\n")}${more > 0 ? `\n- and ${more} more` : ""}` : "",
    `How to fix it: ${fix}`,
    snippet ? fence(snippet.code, snippet.language) : "",
    doubt ? `We are not certain: ${doubt}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function fixesText(report: Report, findings: Finding[]): string {
  return [`# What to fix on ${report.outline.address}`, ...findings.map((finding, index) => findingText(finding, index + 1)), `Checked with ${site.name}: ${site.url}`].join("\n\n") + "\n";
}

const dateText = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function reportText(report: Report, findings: Finding[]): string {
  const { areas, overall, lean } = judge(report.findings, report.passed);
  const rows = AREAS.map(({ id, name, weight }) => {
    const score = areas.find((area) => area.id === id)?.score;
    return `| ${name} | ${score ?? "not checked"} | ${weight} |`;
  });
  return [
    `# ${report.outline.address} leans ${degreesText(lean)}°`,
    `${verdictWords(lean)} Overall score: ${Math.round(overall)} of 100. Surveyed on ${dateText(report.checkedAt)}: ${report.page.url}`,
    `| Area | Score | Weight |\n| --- | --- | --- |\n${rows.join("\n")}`,
    `Lean = (100 - overall score) x 0.12 degrees.`,
    `## What leans`,
    ...(findings.length ? findings.map((finding, index) => findingText(finding, index + 1)) : ["Nothing. Every check that could run has passed."]),
    `## Template look: ${report.template.score} of 100`,
    TEMPLATE_NOTE,
    report.template.signs.map((sign) => `- ${sign.title}`).join("\n"),
    `## Built with`,
    report.technologies.map((item) => `- ${inline(item.name)}${item.version ? ` ${inline(item.version)}` : ""}: ${inline(item.evidence)}`).join("\n") || "We recognised nothing.",
    `## What stands straight`,
    report.passed.map((check) => `- ${inline(check.text)}`).join("\n"),
    report.skipped.length ? `## Not checked\n\n${report.skipped.map((check) => `- ${inline(check.text)}: ${inline(check.reason)}`).join("\n")}` : "",
    LIMITS_NOTE,
    `Made with ${site.name}: ${site.url}`,
  ]
    .filter(Boolean)
    .join("\n\n") + "\n";
}

/** The order of the list on the page and in every export. */
export function effectText(finding: Finding, report: Report): string {
  const degrees = leanFrom(finding, judge(report.findings, report.passed).areas);
  return degrees ? `${degrees.toFixed(degrees < 0.1 ? 2 : 1)}°` : "";
}

/** "marigoldbakery-example-plumbline.md" */
export function fileNameFor(report: Report): string {
  const name = report.outline.address.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "site";
  return `${name}-plumbline.md`;
}
