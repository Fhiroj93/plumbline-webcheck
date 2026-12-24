import type { CSSProperties } from "react";
import { AREAS, type AreaId } from "@/data/areas";
import { leanOf } from "@/lib/survey/score";
import type { AreaScore } from "@/lib/survey/types";

export type Filter = AreaId | "all";

interface PostsProps {
  areas: AreaScore[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
}

/** Seven fence posts, one for each area. Each leans by its own score and shows only its findings when pressed. */
export function Posts({ areas, filter, onFilter }: PostsProps) {
  return (
    <div className="posts" role="group" aria-label="Scores out of 100. Press one to see only its findings">
      {AREAS.map(({ id, short }) => {
        const score = areas.find((area) => area.id === id)?.score ?? null;
        const isOn = filter === id;
        return (
          <button
            key={id}
            type="button"
            className="post"
            aria-pressed={isOn}
            data-dim={(filter !== "all" && !isOn) || undefined}
            onClick={() => onFilter(isOn ? "all" : id)}
          >
            <span className="post-score">{score ?? <abbr title="Not checked">–</abbr>}</span>
            <svg viewBox="0 0 40 74" aria-hidden="true" style={{ "--post-lean": `${score === null ? 0 : leanOf(score)}deg` } as CSSProperties}>
              <path className="post-plumb" d="M20 0V72" />
              <path className={score === null ? "post-wood d-dashed" : "post-wood"} d="M14 73V9l6-8 6 8v64z" />
            </svg>
            <span className="post-name">{short}</span>
          </button>
        );
      })}
    </div>
  );
}
