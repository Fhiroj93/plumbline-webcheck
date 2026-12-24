"use client";

import type { ReactNode } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { Heading } from "@/components/ui/Heading";
import { saveFile } from "@/lib/report/save";
import { fileNameFor, fixesText, reportText } from "@/lib/report/text";
import type { Finding, Report } from "@/lib/survey/types";
import { PrintReport } from "./PrintReport";

function Row({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <li>
      <div>
        <h3>{title}</h3>
        <p>{about}</p>
      </div>
      <div className="take-actions">{children}</div>
    </li>
  );
}

interface TakeAwayProps {
  report: Report;
  /** All findings, biggest effect first, and those that are not ticked off. */
  findings: Finding[];
  open: Finding[];
}

/** What a visitor can carry out of here: the fixes, the whole report as a file, and paper. */
export function TakeAway({ report, findings, open }: TakeAwayProps) {
  return (
    <section className="section take" data-field="b" data-band="" aria-labelledby="take-title">
      <span className="hang" data-hang="" />
      <Heading id="take-title" wide={["Take it with you"]} narrow={["Take it", "with you"]} />
      <ul className="take-list">
        <Row title="The fixes" about="Every finding you have not ticked, with its evidence and code. Paste it into a mail, an issue or your coding assistant.">
          <CopyButton text={() => fixesText(report, open)}>Copy all fixes</CopyButton>
        </Row>
        <Row title="The whole report" about="Scores, findings, template look, technologies and what we could not check, as a Markdown file.">
          <button type="button" className="button box" onClick={() => saveFile(fileNameFor(report), reportText(report, findings))}>
            Save as Markdown
          </button>
        </Row>
        <Row title="On paper" about="A clean print layout with everything opened. Choose “Save as PDF” to send it to a client.">
          <button type="button" className="button box" onClick={() => window.print()}>
            Print
          </button>
        </Row>
      </ul>
      <PrintReport report={report} findings={findings} />
    </section>
  );
}
