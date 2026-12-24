import { memo } from "react";
import type { Drawing, Part } from "@/lib/drawing/layout";
import type { Shape } from "@/lib/drawing/pen";

function ShapeView({ shape }: { shape: Shape }) {
  switch (shape.kind) {
    case "line":
      return <path className={shape.dashed ? "d-line d-dashed" : shape.heavy ? "d-line d-heavy" : "d-line"} d={shape.d} pathLength={shape.dashed ? undefined : 1} />;
    case "words":
      return <path className="d-words" d={shape.d} strokeWidth={shape.thick} pathLength={1} />;
    case "area":
      return <rect className={`d-area d-${shape.tone}`} x={shape.x} y={shape.y} width={Math.max(0, shape.w)} height={Math.max(0, shape.h)} />;
    case "text":
      return (
        <text
          className={`d-text d-ink-${shape.tone}`}
          x={shape.x}
          y={shape.y}
          fontSize={shape.size}
          fontWeight={shape.weight}
          style={{ fontStretch: `${shape.width}%` }}
          transform={shape.turn ? `rotate(${shape.turn} ${shape.x} ${shape.y})` : undefined}
          textAnchor={shape.anchor}
          textLength={shape.length}
          lengthAdjust="spacingAndGlyphs"
        >
          {shape.text}
        </text>
      );
  }
}

/** One part of the page. Memoised, because a finished part never changes while others are still being drawn. */
export const PartView = memo(function PartView({ part, mirrorAt }: { part: Part; mirrorAt?: number }) {
  const lines = part.shapes.filter((shape) => shape.kind !== "text");
  const texts = part.shapes.filter((shape) => shape.kind === "text");
  return (
    <g data-part={part.id}>
      <g transform={mirrorAt === undefined ? undefined : `matrix(-1 0 0 1 ${mirrorAt} 0)`}>
        {lines.map((shape, index) => (
          <ShapeView key={index} shape={shape} />
        ))}
      </g>
      {texts.map((shape, index) => (
        <ShapeView key={index} shape={shape} />
      ))}
    </g>
  );
});

interface SheetProps {
  drawing: Drawing;
  /** What the drawing shows, in words. Without it the drawing is hidden from screen readers. */
  label?: string;
  className?: string;
  children?: React.ReactNode;
}

/** The elevation of a page as SVG. It takes its colours from the field it lies on. */
export function Sheet({ drawing, label, className = "", children }: SheetProps) {
  const { x, y, w, h } = drawing.view;
  return (
    <svg className={`sheet ${className}`} viewBox={`${x} ${y} ${w} ${h}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {drawing.parts.map((part) => (
        <PartView key={part.id} part={part} mirrorAt={drawing.isMirrored ? drawing.width : undefined} />
      ))}
      {children}
    </svg>
  );
}
