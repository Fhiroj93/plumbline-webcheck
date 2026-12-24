import type { ActiveFinding } from "@/lib/app/active-finding";
import type { SurveyState } from "@/lib/app/survey-store";
import type { Drawing } from "@/lib/drawing/layout";
import type { Marker } from "@/lib/drawing/markers";
import { unitFor, type Room } from "@/lib/drawing/room";
import type { Verdict as Score } from "@/lib/survey/score";
import type { Finding } from "@/lib/survey/types";
import { fitLine } from "@/lib/type/fit";
import { Beyond } from "@/components/line/Beyond";
import { Elevation } from "./Elevation";
import { Posts, type Filter } from "./Posts";
import { Verdict } from "./Verdict";

interface BenchProps {
  state: SurveyState;
  room: Room;
  drawing: Drawing | null;
  markers: Marker[];
  active: ActiveFinding;
  score: Score | null;
  findings: Finding[];
  label?: string;
  filter: Filter;
  onFilter: (filter: Filter) => void;
  onPick: (id: string) => void;
  onStop: () => void;
}

/** The part of the survey that stays in view: the drawing on both sides of the string, and the number. */
export function Bench({ state, room, drawing, markers, active, score, findings, label, filter, onFilter, onPick, onStop }: BenchProps) {
  const { hang, ground, left, right, margin, isWide, width } = room;
  const unit = drawing ? unitFor(room, drawing) : 1;
  const address = (state.outline?.address ?? state.address).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  const measure = isWide ? left : width - margin;
  const fit = fitLine(address, measure, isWide ? 34 : 27, { widest: 110, narrowest: 62 });
  const isSmall = fit.size < 15;
  const open = findings.filter((finding) => finding.severity !== "note" && !state.fixed.has(finding.id));

  const layer = (isLabelled: boolean) => (
    <>
      <p className="stage-address" title={address} style={{ left: margin, width: measure, fontSize: isSmall ? 15 : fit.size, fontStretch: `${fit.width}%` }}>
        {address}
      </p>
      {state.isSample && (
        <p className="stage-sample" style={{ left: margin, top: ground + 22 }}>
          A sample. This bakery is made up.
        </p>
      )}
      <div className="ground-line" style={{ top: ground }} />
      {drawing && <Elevation drawing={drawing} unit={unit} foot={{ x: hang, y: ground }} markers={markers} active={active} fixed={state.fixed} onPick={onPick} label={isLabelled ? label : undefined} room={isWide ? right - hang - 20 : hang - 4} />}
    </>
  );

  return (
    <>
      <div className="stage-layer" data-field="a">
        {layer(true)}
      </div>
      <Beyond at={`${hang}px`}>
        <div className="stage-layer" data-field="b">
          {layer(false)}
        </div>
      </Beyond>
      {/* When there is nothing to draw, the words come right below the address on phones. A short string leaves them room. */}
      <span className="hang" data-hang={isWide ? "" : state.failure ? "0.2" : "0.98"} style={{ left: hang }} />
      <div className="stage-front" style={{ left: margin, width: isWide ? left : "auto", right: isWide ? "auto" : margin }}>
        {!state.failure && <Verdict state={state} score={score} open={open} measure={isWide ? left : hang - margin - 26} largest={isWide ? 176 : 92} onStop={onStop} />}
        {isWide && score && state.isDrawn && (
          <div data-field="a" className="stage-posts">
            <Posts areas={score.areas} filter={filter} onFilter={onFilter} />
          </div>
        )}
      </div>
    </>
  );
}
