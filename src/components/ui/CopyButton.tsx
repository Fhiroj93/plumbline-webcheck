"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { copyText } from "@/lib/report/save";

interface CopyButtonProps {
  /** A function is only called on click, so that long texts are not built for nothing. */
  text: string | (() => string);
  children: ReactNode;
  className?: string;
}

/** Copies a text and says so in the same place, without changing its own width. */
export function CopyButton({ text, children, className = "button box" }: CopyButtonProps) {
  const [result, setResult] = useState<"" | "Copied" | "Not copied">("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const isCopied = await copyText(typeof text === "string" ? text : text());
    setResult(isCopied ? "Copied" : "Not copied");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(""), 1800);
  };

  return (
    <button type="button" className={`${className} copy`} data-result={result || undefined} onClick={copy}>
      <span className="copy-label">{children}</span>
      <span className="copy-result" role="status">
        {result && (
          <>
            {result === "Copied" && (
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M2 8.6 6.2 13 14 3" pathLength={1} />
              </svg>
            )}
            {result}
          </>
        )}
      </span>
    </button>
  );
}
