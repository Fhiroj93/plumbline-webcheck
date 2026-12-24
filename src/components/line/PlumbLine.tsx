"use client";

import { useEffect, useRef } from "react";
import { registerLine } from "@/lib/motion/plumb";
import { PlumbView } from "@/lib/motion/plumb-view";

/** The string and its weight, above everything else. Only the weight can be touched. It says nothing that is not on the page as text. */
export function PlumbLine() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const grip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current || !canvas.current || !grip.current) return;
    const view = new PlumbView({ root: root.current, canvas: canvas.current, grip: grip.current });
    registerLine(view);
    return () => {
      registerLine(null);
      view.destroy();
    };
  }, []);

  return (
    <div ref={root} className="plumb" aria-hidden="true">
      <canvas ref={canvas} />
      <div ref={grip} className="plumb-grip" />
    </div>
  );
}
