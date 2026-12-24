import type { WindowSize } from "@/lib/window-size";
import type { Drawing } from "./layout";

/** Where things stand on the survey screen, in pixels. The drawing is always centred on the string. */
export interface Room {
  isWide: boolean;
  /** Distance of the string from the left edge. */
  hang: number;
  /** The ground line, from the top of the window. */
  ground: number;
  /** The space above the ground that the drawing may use. */
  width: number;
  height: number;
  margin: number;
  /** Width of the column to the left of the drawing, and start of the one to the right. */
  left: number;
  right: number;
  /** How many times higher than wide the drawing may be. */
  tall: number;
}

/** Below this width the drawing and the list stand below each other. */
export const WIDE = 960;

/** Pixels for one unit of a drawing, so that it fills its room. */
export const unitFor = (room: Room, { view, ground }: Drawing) => Math.min(room.width / view.w, room.height / (ground - view.y));

const between = (least: number, value: number, most: number) => Math.min(most, Math.max(least, value));

export function roomFor({ width: across, height: down }: WindowSize): Room {
  if (across < WIDE) {
    const [ground, top] = [down - 62, 214];
    const height = Math.max(300, ground - top);
    // Room for the lean is kept free from the start, so that the drawing does not have to step back much.
    const width = Math.min((across - 12) / 1.13, height / 1.12);
    return { isWide: false, hang: across / 2, ground: top + height, width, height, margin: across < 480 ? 20 : 32, left: across, right: 0, tall: between(1.15, (height + 34) / width, 1.85) };
  }
  const margin = across < 1200 ? 32 : 48;
  const hang = Math.round(across * 0.44);
  const ground = down - (down < 800 ? 92 : 116);
  const height = Math.max(340, ground - (down < 800 ? 88 : 108));
  const left = between(236, across * 0.235, 350);
  const width = Math.min((hang - margin - left - 14) * 2, height / 1.12);
  const right = Math.round(hang + width / 2 + (across < 1200 ? 34 : 68));
  return { isWide: true, hang, ground, width, height, margin, left, right, tall: between(1.15, (height + 40) / width, 1.55) };
}
