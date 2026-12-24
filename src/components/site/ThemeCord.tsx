"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { Cord } from "@/lib/motion/cord";
import { wipeAlongLine } from "@/lib/motion/theme-wipe";
import { useTheme } from "@/lib/theme";

/** A pull cord that switches between daylight drawing and blueprint. Drag it down, click it, or press Enter. */
export function ThemeCord() {
  const { theme, setTheme } = useTheme();
  const button = useRef<HTMLButtonElement>(null);
  const pull = useEffectEvent(() => void setTheme(theme === "dark" ? "light" : "dark", wipeAlongLine));

  useEffect(() => {
    if (!button.current) return;
    const cord = new Cord(button.current, () => pull());
    return () => cord.destroy();
  }, []);

  return (
    <button ref={button} type="button" className="cord" aria-label={theme === "dark" ? "Switch to light" : "Switch to dark"} title="Pull for light or dark">
      <svg viewBox="0 0 44 120" aria-hidden="true">
        <path className="cord-string" d="M22 -70V84" />
        <path className="cord-knob" d="M19 84h6v5h3.5c2.6 3 4 6.7 4 10.5 0 5.8-4.7 9.5-10.5 9.5s-10.5-3.7-10.5-9.5c0-3.8 1.4-7.5 4-10.5H19z" />
        <path className="cord-ring" d="M12.6 95h18.8" />
      </svg>
    </button>
  );
}
