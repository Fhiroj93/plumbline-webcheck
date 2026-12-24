"use client";

import { useState, type CSSProperties } from "react";
import { Heading } from "@/components/ui/Heading";
import { AREAS, type AreaId } from "@/data/areas";
import { degreesText } from "@/lib/numbers";
import { leanOf, overallScore, POINTS } from "@/lib/survey/score";
import type { AreaScore } from "@/lib/survey/types";

/**
 * The maths as a wall of seven courses. A course is as high as its area counts, and it is a slider:
 * push it out of line and the wall leans. The string hangs where the edge of a perfect wall would be.
 */
export function MathsSection({ scores, isMine }: { scores: AreaScore[]; isMine: boolean }) {
  const start = Object.fromEntries(scores.map((area) => [area.id, area.score])) as Record<AreaId, number | null>;
  const [values, setValues] = useState(start);
  const isChanged = AREAS.some(({ id }) => values[id] !== start[id]);
  const areas = AREAS.map(({ id }) => ({ id, score: values[id], lost: 0 }));
  const overall = overallScore(areas);
  const lean = leanOf(overall);
  const counted = AREAS.filter(({ id }) => values[id] !== null);
  const weight = counted.reduce((sum, area) => sum + area.weight, 0);

  return (
    <section className="section maths" id="maths" data-field="b" data-band="" aria-labelledby="maths-title">
      <span className="hang" data-hang="0.93" />
      <Heading id="maths-title" wide={["How the lean is worked out"]} narrow={["How the lean", "is worked out"]} />
      <div className="maths-grid">
        <div className="wall-ground">
          <div className="wall" style={{ "--wall-lean": `${lean.toFixed(2)}deg` } as CSSProperties}>
            {AREAS.map(({ id, name, weight: counts }) => {
              const score = values[id];
              return (
                <label key={id} className="course" style={{ "--counts": counts, "--off": score === null ? 0 : (100 - score) / 100 } as CSSProperties}>
                  <span className="course-stone" aria-hidden="true">
                    <b>{score ?? "not checked"}</b>
                    {name}
                  </span>
                  <input type="range" min={0} max={100} dir="rtl" value={score ?? 100} disabled={score === null} aria-label={`${name}, counts ${counts} of 100`} onChange={(event) => setValues({ ...values, [id]: Number(event.target.value) })} />
                </label>
              );
            })}
          </div>
        </div>
        <div className="maths-words">
          <p>
            Every area starts with 100 points. A big problem takes {POINTS.high}, a medium one {POINTS.medium}, a small one {POINTS.low}. A note takes nothing.
          </p>
          <p>The height of a stone shows how much its area counts. The overall score is the weighted average. An area that could not be checked is left out.</p>
          <p className="maths-sum" aria-live="polite">
            <span>Overall</span>
            <b>{overall.toFixed(1)}</b>
            <span>Missing to 100</span>
            <b>{(100 - overall).toFixed(1)}</b>
            <span>Times 0.12 degrees</span>
            <b className="maths-lean">{degreesText(lean)}°</b>
          </p>
          <p>
            {isMine ? "These are the scores of your page. " : "These are the scores of the sample. "}
            Push the stones and see what each area is worth{weight < 100 ? `. The weights that are left add up to ${weight}` : ""}.{" "}
            {isChanged && (
              <button type="button" className="link" onClick={() => setValues(start)}>
                Put them back
              </button>
            )}
          </p>
          <p>A page with a score of 0 would lean 12 degrees. The tower of Pisa leans about 4.</p>
        </div>
      </div>
    </section>
  );
}
