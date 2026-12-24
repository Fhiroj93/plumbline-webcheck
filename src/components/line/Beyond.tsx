import type { CSSProperties, ReactNode } from "react";

interface BeyondProps {
  /** Where the string hangs until the plumb line is running, for example "42%" or "634px". */
  at?: string;
  /** False when the string no longer cuts these children. */
  isCut?: boolean;
  children?: ReactNode;
}

/**
 * Shows its children only to the right of the string. They are always a copy of what lies on the
 * left, so screen readers skip them. The outer box is cut along the string, and the inner one keeps
 * the content in a layer of its own. See src/lib/motion/cut.ts.
 */
export function Beyond({ at, isCut = true, children }: BeyondProps) {
  return (
    <div className="beyond" data-split={isCut ? "" : undefined} aria-hidden="true" style={at ? ({ "--hang": at } as CSSProperties) : undefined}>
      <div className="beyond-back">{children}</div>
    </div>
  );
}
