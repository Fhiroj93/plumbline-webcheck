import { site } from "@/config/site";
import { AREAS, areaName } from "@/data/areas";
import { degreesText } from "@/lib/numbers";
import { LIMITS_NOTE, TEMPLATE_NOTE } from "@/lib/report/text";
import { judge, verdictWords } from "@/lib/survey/score";
import type { Finding, Report } from "@/lib/survey/types";

/** The report for paper, with everything opened. The browser shows it only when it prints. */
export function PrintReport({ report, findings }: { report: Report; findings: Finding[] }) {
  const { areas, overall, lean } = judge(report.findings, report.passed);
  return (
    <article className="paper-report">
      <h1>
        {report.outline.address} leans {degreesText(lean)}°
      </h1>
      <p>
        {verdictWords(lean)} Overall score {Math.round(overall)} of 100. Page: {report.page.url}. Checked on {report.checkedAt.slice(0, 10)}.
      </p>
      <table>
        <tbody>
          {AREAS.map(({ id, name, weight }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td>{areas.find((area) => area.id === id)?.score ?? "not checked"}</td>
              <td>counts {weight} of 100</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>What leans</h2>
      <ol>
        {findings.map((finding) => (
          <li key={finding.id}>
            <h3>{finding.title}</h3>
            <p>
              {areaName(finding.area)}. {finding.why}
            </p>
            <ul>
              {finding.evidence.map((item, index) => (
                <li key={index}>
                  {item.code ? <code>{item.text}</code> : <span>{item.text}</span>} {item.note}
                </li>
              ))}
            </ul>
            <p>
              <strong>Fix:</strong> {finding.fix}
            </p>
            {finding.snippet && <pre>{finding.snippet.code}</pre>}
          </li>
        ))}
      </ol>
      <h2>Template look: {report.template.score} of 100</h2>
      <p>{TEMPLATE_NOTE}</p>
      <p>{report.template.signs.map((sign) => sign.title).join(". ")}</p>
      <h2>What we did not see</h2>
      <p>{LIMITS_NOTE}</p>
      <p>
        Made with {site.name}: {site.url}
      </p>
    </article>
  );
}
