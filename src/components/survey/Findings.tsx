"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { areaName } from "@/data/areas";
import { glide } from "@/lib/motion/glide";
import { count } from "@/lib/numbers";
import { effectText } from "@/lib/report/text";
import type { AreaScore, Finding, Report } from "@/lib/survey/types";
import { FindingRow } from "./FindingRow";
import { Posts, type Filter } from "./Posts";

interface FindingsProps {
  report: Report;
  /** All findings, biggest effect first. */
  findings: Finding[];
  areas: AreaScore[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
  open: string | null;
  onOpen: (id: string | null) => void;
  active: string | null;
  onActive: (id: string | null) => void;
  fixed: ReadonlySet<string>;
  onFixed: (id: string) => void;
  /** On phones the posts stand above the list. On wide windows they stand beside the drawing. */
  hasPosts: boolean;
}

const FIRST = 12;

/** Everything that leans, biggest effect first. Notes that cost nothing come last. */
export function Findings({ report, findings, areas, filter, onFilter, open, onOpen, active, onActive, fixed, onFixed, hasPosts }: FindingsProps) {
  const list = useRef<HTMLDivElement>(null);
  const [showsAll, setShowsAll] = useState(false);
  const matching = findings.flatMap((finding, index) => (filter === "all" || finding.area === filter ? [{ finding, index }] : []));
  // An opened finding is always in the list, also when it was opened from the drawing.
  const isLong = !showsAll && filter === "all" && matching.length > FIRST + 3 && !matching.slice(FIRST).some(({ finding }) => finding.id === open);
  const shown = isLong ? matching.slice(0, FIRST) : matching;
  const move = (change: () => void) => glide(list.current?.querySelectorAll(".finding, .findings-end") ?? [], () => flushSync(change));
  const leaning = findings.filter((finding) => finding.severity !== "note" && !fixed.has(finding.id)).length;

  return (
    <div ref={list} className="findings">
      <h2 className="findings-title">{leaning ? `${count(leaning, "thing")} ${leaning === 1 ? "leans" : "lean"}` : "Nothing leans"}</h2>
      {hasPosts && <Posts areas={areas} filter={filter} onFilter={(next) => move(() => onFilter(next))} />}
      <p className="findings-order">
        {filter === "all" ? "Biggest effect first. Tick what you have fixed and watch the page straighten." : `Only ${areaName(filter)}. `}
        {filter !== "all" && (
          <button type="button" className="link" onClick={() => move(() => onFilter("all"))}>
            Show all
          </button>
        )}
      </p>
      <ol className="findings-list">
        {shown.map(({ finding, index }) => (
          <FindingRow
            key={finding.id}
            finding={finding}
            number={finding.severity === "note" ? null : index + 1}
            effect={effectText(finding, report)}
            isOpen={open === finding.id}
            isActive={active === finding.id}
            isFixed={fixed.has(finding.id)}
            onOpen={() => move(() => onOpen(open === finding.id ? null : finding.id))}
            onActive={(isActive) => onActive(isActive ? finding.id : null)}
            onFixed={() => onFixed(finding.id)}
          />
        ))}
      </ol>
      {!shown.length && <p className="findings-none">Nothing leans here. Every check in this area that could run has passed.</p>}
      <div className="findings-end">
        {isLong && (
          <button type="button" className="button box" onClick={() => move(() => setShowsAll(true))}>
            Show {matching.length - FIRST} smaller ones
          </button>
        )}
      </div>
    </div>
  );
}
