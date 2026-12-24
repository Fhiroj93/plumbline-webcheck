import { CopyButton } from "@/components/ui/CopyButton";
import type { SurveyState } from "@/lib/app/survey-store";
import { degreesText } from "@/lib/numbers";
import { fixesText } from "@/lib/report/text";
import { verdictWords, type Verdict as Score } from "@/lib/survey/score";
import type { Finding } from "@/lib/survey/types";
import { fitLine } from "@/lib/type/fit";
import { nowText } from "./SiteLog";

interface VerdictProps {
  state: SurveyState;
  score: Score | null;
  /** Findings that are not ticked off, biggest effect first. */
  open: Finding[];
  /** The width the big number may fill, in pixels. */
  measure: number;
  largest: number;
  /** Leaves this survey and goes back to the first screen. */
  onStop: () => void;
}

/** The number everyone remembers, and one plain sentence about it. While the survey runs, it says what happens now. */
export function Verdict({ state, score, open, measure, largest, onStop }: VerdictProps) {
  if (!score || !state.isDrawn) {
    return (
      <div className="verdict" data-field="a">
        <p className="verdict-now" role="status">
          {nowText(state.steps)}
        </p>
        <button type="button" className="link verdict-stop" onClick={onStop}>
          Stop
        </button>
      </div>
    );
  }
  const { lean, overall } = score;
  const number = `${degreesText(lean)}°`;
  // Room for two digits, so that the number does not change its size while it counts.
  const { size, width } = fitLine(number.length > 4 ? "12.0°" : "8.8°", measure, largest);
  return (
    <div className="verdict" data-field="a">
      <p className="verdict-leans">
        <span aria-hidden="true">leans</span>
        <span className="sr-only" role="status">{`${state.address} leans ${number}. The overall score is ${Math.round(overall)} of 100.`}</span>
      </p>
      <p className="verdict-number" aria-hidden="true" data-lean-number="" style={{ fontSize: size, fontStretch: `${width}%` }} />
      <div className="verdict-words" data-field="b">
        <p>{state.fixed.size ? `That is where it would stand with ${state.fixed.size === 1 ? "one thing" : `${state.fixed.size} things`} fixed.` : verdictWords(lean)}</p>
        <p className="verdict-score">
          {Math.round(overall)} of 100.{" "}
          <a className="link" href="#maths">
            See the maths
          </a>
        </p>
      </div>
      <div className="verdict-actions">
        {open.length > 0 && state.report && (
          <CopyButton className="button button-solid box" text={() => fixesText(state.report!, open)}>
            Copy all fixes
          </CopyButton>
        )}
        <button type="button" className="link" onClick={onStop}>
          Check another
        </button>
      </div>
    </div>
  );
}
