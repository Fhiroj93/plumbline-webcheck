import type { CSSProperties } from "react";
import { fitBlock } from "@/lib/type/fit-block";

interface HeadingProps {
  /** Line breaks for wide windows, and for phones. */
  wide: string[];
  narrow: string[];
  id?: string;
  /** Largest size on wide windows, as a share of the column. Short headings would get enormous without it. */
  largest?: number;
  as?: "h1" | "h2";
}

function Block({ lines, className, largest }: { lines: string[]; className: string; largest?: number }) {
  const { size, widths } = fitBlock(lines, { largest });
  return (
    <span className={className} style={{ "--size": size.toFixed(4) } as CSSProperties}>
      {lines.map((line, index) => (
        <span key={line} style={{ fontStretch: `${widths[index]}%` }}>
          {line}{" "}
        </span>
      ))}
    </span>
  );
}

/** A section heading that fills its column from mark to mark. Every line is stretched by the width axis of the typeface. */
export function Heading({ wide, narrow, id, largest, as: Tag = "h2" }: HeadingProps) {
  return (
    <div className="heading">
      <Tag id={id}>
        <Block lines={wide} className="heading-wide" largest={largest} />
        <Block lines={narrow} className="heading-narrow" />
      </Tag>
    </div>
  );
}
