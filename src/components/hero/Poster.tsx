import type { CSSProperties } from "react";
import { textWidth, type Fit } from "@/lib/type/fit";
import { HERO_LINES } from "@/lib/type/hero-fit";

export const lineStyle = ({ size, width }: Fit) => ({ fontSize: `${size.toFixed(1)}px`, fontStretch: `${width}%` });

/**
 * The big sentence. It is drawn twice, once in the colours of each field, and the right-hand copy is
 * cut along the string. That is why the letters change colour exactly where the string hangs.
 */
export function Poster({ address, fits }: { address: string; fits: Fit[] | null }) {
  const lines = [HERO_LINES[0], address || HERO_LINES[1], HERO_LINES[2]];
  const firstWord = fits ? { "--first-word": `${(textWidth(HERO_LINES[0], fits[0].width) * fits[0].size).toFixed(1)}px` } : {};
  return (
    <div className="poster" style={firstWord as CSSProperties}>
      {lines.map((line, index) => (
        <span key={index} className={index === 1 && !address ? "poster-line poster-hint" : "poster-line"} data-line={index} style={fits ? lineStyle(fits[index]) : undefined}>
          {line}
        </span>
      ))}
      <span className="measure poster-measure">Type an address</span>
    </div>
  );
}
