"use client";

import { useEffect, useRef } from "react";
import { registerLine } from "@/lib/motion/plumb";
import { PlumbView } from "@/lib/motion/plumb-view";
import { Bob } from "./Bob";

/** The string and its weight, above everything else. Only the weight can be touched. It says nothing that is not on the page as text. */
export function PlumbLine() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const bob = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current || !canvas.current || !bob.current) return;
    const view = new PlumbView({ root: root.current, canvas: canvas.current, bob: bob.current });
    registerLine(view);
    return () => {
      registerLine(null);
      view.destroy();
    };
  }, []);

  return (
    <div ref={root} className="plumb" aria-hidden="true">
      <canvas ref={canvas} />
      <div ref={bob} className="plumb-bob">
        <Bob />
      </div>
    </div>
  );
}
