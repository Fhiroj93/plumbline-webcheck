import type { CSSProperties } from "react";
import { Sheet } from "@/components/drawing/Sheet";
import { useActiveId, useIsActive, type ActiveFinding } from "@/lib/app/active-finding";
import type { Drawing } from "@/lib/drawing/layout";
import type { Marker } from "@/lib/drawing/markers";

interface ElevationProps {
  drawing: Drawing;
  /** Pixels for one unit of the drawing. */
  unit: number;
  /** Where the middle of the wall meets the ground. */
  foot: { x: number; y: number };
  markers: Marker[];
  active: ActiveFinding;
  fixed: ReadonlySet<string>;
  onPick: (id: string) => void;
  label?: string;
  /** Pixels between the string and the nearest thing to the right that the drawing must not touch. */
  room?: number;
}

/** The frame around the part of the page that the active finding is about. */
function Focus({ drawing, markers, active }: Pick<ElevationProps, "drawing" | "markers" | "active">) {
  const id = useActiveId(active);
  const box = drawing.parts.find((item) => item.id === markers.find((marker) => marker.id === id)?.part)?.box;
  return box && <rect className="d-focus" x={box.x - 4} y={box.y - 4} width={box.w + 8} height={box.h + 8} />;
}

function MarkerView({ marker, index, active, isFixed, onPick }: { marker: Marker; index: number; isFixed: boolean } & Pick<ElevationProps, "active" | "onPick">) {
  const { x, y, size } = marker;
  const isActive = useIsActive(active, marker.id);
  return (
    <g className="marker" data-active={isActive || undefined} data-fixed={isFixed || undefined} style={{ "--order": index } as CSSProperties} onClick={() => onPick(marker.id)}>
      <path className="marker-leader" d={marker.leader} />
      <circle className="marker-end" cx={marker.end.x} cy={marker.end.y} r={2} />
      <g className="marker-sign" style={{ transformOrigin: `${x}px ${y}px` }}>
        <circle cx={x} cy={y} r={size} />
        {isFixed ? (
          <path className="marker-tick" d={`M${x - size * 0.45} ${y}l${size * 0.32} ${size * 0.35} ${size * 0.58} ${-size * 0.68}`} />
        ) : (
          <text x={x} y={y + size * 0.4} fontSize={size * 1.16}>
            {marker.number}
          </text>
        )}
      </g>
    </g>
  );
}

/** The drawn page, standing on the ground line and ready to lean. Shown twice: once in the colours of each field. */
export function Elevation({ drawing, unit, foot, markers, active, fixed, onPick, label, room }: ElevationProps) {
  const { view, width, ground } = drawing;
  const above = ground - view.y;
  const middle = width / 2;
  const reach = above + 18;
  const end = { x: Math.sin(Math.PI / 15) * reach, y: Math.cos(Math.PI / 15) * reach };
  return (
    <div className="elevation" style={{ width: view.w * unit, left: foot.x - (view.w * unit) / 2, top: foot.y - above * unit }}>
      <div className="elevation-body" data-leans={room ? [(view.w / 2) * unit, above * unit, room].map(Math.round).join(" ") : ""} style={{ transformOrigin: `50% ${(above / view.h) * 100}%` }}>
        <Sheet drawing={drawing} label={label}>
          <path className="d-axis" d={`M${middle} ${view.y - 24}V${ground}`} />
          <text className="d-angle" data-lean-number="" x={middle + 9} y={view.y - 11} />
          <Focus drawing={drawing} markers={markers} active={active} />
          {markers.map((marker, index) => (
            <MarkerView key={marker.id} marker={marker} index={index} active={active} isFixed={fixed.has(marker.id)} onPick={onPick} />
          ))}
        </Sheet>
      </div>
      <svg className="elevation-arc" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} aria-hidden="true">
        <path data-lean-arc="" pathLength={12} d={`M${middle} ${ground - reach}A${reach} ${reach} 0 0 1 ${middle + end.x} ${ground - end.y}`} />
      </svg>
      <i className="guide guide-x" />
      <i className="guide guide-y" />
    </div>
  );
}
