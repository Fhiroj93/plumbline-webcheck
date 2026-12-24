import { CopyButton } from "@/components/ui/CopyButton";
import { areaName } from "@/data/areas";
import type { Evidence, Finding } from "@/lib/survey/types";
import { findingText } from "@/lib/report/text";

interface FindingRowProps {
  finding: Finding;
  /** Its number on the drawing. Notes cost nothing and have none. */
  number: number | null;
  /** "0.6°" */
  effect: string;
  isOpen: boolean;
  isActive: boolean;
  isFixed: boolean;
  onOpen: () => void;
  onActive: (isActive: boolean) => void;
  onFixed: () => void;
}

function EvidenceView({ evidence }: { evidence: Evidence }) {
  const { text, line, note, code } = evidence;
  return (
    <li>
      {code ? <code>{text}</code> : <q>{text}</q>}
      {(line || note) && <span className="evidence-note">{[line && `line ${line}`, note].filter(Boolean).join(", ")}</span>}
    </li>
  );
}

function FindingBody({ finding }: { finding: Finding }) {
  const { evidence, more, why, fix, snippet, doubt } = finding;
  return (
    <div className="finding-body">
      <p>{why}</p>
      {evidence.length > 0 && (
        <>
          <h4>Seen on the page</h4>
          <ul className="evidence">
            {evidence.map((item, index) => (
              <EvidenceView key={index} evidence={item} />
            ))}
            {more > 0 && <li className="evidence-note">and {more} more</li>}
          </ul>
        </>
      )}
      <h4>How to fix it</h4>
      <p>{fix}</p>
      {snippet && (
        <div className="snippet">
          <pre tabIndex={0} aria-label="Code to copy">
            <code>{snippet.code}</code>
          </pre>
          <CopyButton className="button box snippet-copy" text={snippet.code}>
            Copy the code
          </CopyButton>
        </div>
      )}
      {doubt && (
        <p className="finding-doubt">
          <strong>We are not certain.</strong> {doubt}
        </p>
      )}
      <CopyButton className="link" text={() => findingText(finding)}>
        Copy this finding
      </CopyButton>
    </div>
  );
}

export function FindingRow({ finding, number, effect, isOpen, isActive, isFixed, onOpen, onActive, onFixed }: FindingRowProps) {
  const bodyId = `finding-${finding.id}-body`;
  return (
    <li id={`finding-${finding.id}`} className="finding" data-active={isActive || undefined} data-fixed={isFixed || undefined} onPointerEnter={() => onActive(true)} onPointerLeave={() => onActive(false)} onFocus={() => onActive(true)}>
      <div className="finding-row">
        <h3>
          <button type="button" className="finding-head" aria-expanded={isOpen} aria-controls={isOpen ? bodyId : undefined} onClick={onOpen}>
            <span className="finding-number" data-note={number === null || undefined}>
              {number ?? ""}
            </span>
            <span className="finding-title">{finding.title}</span>
            <span className="finding-meta">
              {areaName(finding.area)}
              {effect ? `, leans ${effect}` : ", costs nothing"}
            </span>
          </button>
        </h3>
        {number !== null && (
          <label className="finding-tick">
            <input type="checkbox" checked={isFixed} onChange={onFixed} aria-label={`Fixed: ${finding.title}`} />
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path className="tick-box" d="M3.5 3.5h17v17h-17z" />
              <path className="tick-mark" d="M6.5 12.6l4.2 4.6 8-10.4" pathLength={1} />
            </svg>
          </label>
        )}
      </div>
      {isOpen && (
        <div id={bodyId}>
          <FindingBody finding={finding} />
        </div>
      )}
    </li>
  );
}
