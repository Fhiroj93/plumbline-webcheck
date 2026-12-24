import { POINTS } from "@/lib/survey/score";
import type { Finding } from "@/lib/survey/types";
import { LANE, type Drawing, type Part } from "./layout";

/** A numbered brass sign beside the drawing, with a thin line to the part it talks about. */
export interface Marker {
  id: string;
  number: number;
  part: Part["id"];
  x: number;
  y: number;
  leader: string;
  end: { x: number; y: number };
  /** The radius of the sign. */
  size: number;
}

/** The radius that is easy to read, in pixels, and the largest one that fits into its lane. */
const READABLE = 10.5;
const LARGEST = 19;

function partOf(drawing: Drawing, pin: Finding["pin"]): Part {
  const find = (id: Part["id"]) => drawing.parts.find((part) => part.id === id);
  if (pin === undefined) return find("head") as Part;
  // A block that did not fit on the sheet is behind the break line.
  return find(pin) ?? (typeof pin === "number" ? find("break") : undefined) ?? (find("server") as Part);
}

/** Moves the markers of one side apart until none touches its neighbour, as close to their parts as possible. */
export function spread(wanted: number[], from: number, to: number, least: number): number[] {
  const step = Math.min(least, wanted.length > 1 ? (to - from) / (wanted.length - 1) : least);
  const places = [...wanted];
  for (let i = 0; i < places.length; i++) places[i] = Math.max(places[i], i ? places[i - 1] + step : from);
  for (let i = places.length - 1; i >= 0; i--) places[i] = Math.min(places[i], i === places.length - 1 ? to : places[i + 1] - step);
  return places;
}

/** "findings" in the order they are listed. Notes cost nothing, so they get no marker. "unit" is the size of the drawing in pixels per unit. */
export function placeMarkers(drawing: Drawing, findings: Pick<Finding, "id" | "severity" | "pin">[], unit = 1): Marker[] {
  const { width, view } = drawing;
  const size = Math.min(LARGEST, READABLE / unit);
  const counted = findings.flatMap((finding, index) => (POINTS[finding.severity] > 0 ? [{ id: finding.id, number: index + 1, part: partOf(drawing, finding.pin) }] : []));
  const load = { left: 0, right: 0 };
  const seen = new Map<Part["id"], number>();
  const sided = counted.map((item) => {
    const { box } = item.part;
    const middle = (box.x + box.w / 2) / width;
    const nearest = middle < 0.4 ? "left" : middle > 0.6 ? "right" : load.left <= load.right ? "left" : "right";
    // A side that is full gives way, even when its line gets longer.
    const side = load[nearest] - load[nearest === "left" ? "right" : "left"] > 5 ? (nearest === "left" ? "right" : "left") : nearest;
    load[side]++;
    const order = seen.get(item.part.id) ?? 0;
    seen.set(item.part.id, order + 1);
    const inset = Math.min(9, box.h / 2);
    const y = box.y + inset + Math.min(box.h - inset * 2, order * 7);
    return { ...item, side, wanted: y };
  });

  return (["left", "right"] as const).flatMap((side) => {
    const mine = sided.filter((item) => item.side === side).sort((a, b) => a.wanted - b.wanted || a.number - b.number);
    const places = spread(mine.map((item) => item.wanted), view.y + size + 1, view.y + view.h - size - 2, size * 2 + 3);
    return mine.map(({ id, number, part, wanted }, index) => {
      const x = side === "left" ? -LANE + size - 2 : width + LANE - size + 2;
      const [edge, end] = side === "left" ? [-4, Math.max(part.box.x + 3, 3)] : [width + 4, Math.min(part.box.x + part.box.w - 3, width - 3)];
      const from = x + (side === "left" ? size : -size);
      const [y, to] = [Math.round(places[index] * 10) / 10, Math.round(wanted * 10) / 10];
      return { id, number, part: part.id, x, y, size, leader: `M${from} ${y}L${edge} ${to}H${Math.round(end * 10) / 10}`, end: { x: Math.round(end * 10) / 10, y: to } };
    });
  });
}
