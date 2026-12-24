import { lineX, nudgeLine } from "./plumb";

/**
 * The sheet changes from daylight drawing to blueprint. The change runs down the string like a drop
 * of ink: first at the string itself, then out to both edges. Works inside a view transition.
 */
export function wipeAlongLine() {
  const [width, height] = [document.documentElement.clientWidth, innerHeight];
  const x = lineX() ?? width / 2;
  // The edges are this much later than the string.
  const lag = 0.62;
  const far = Math.max(x, width - x) * lag;
  const shape = (y: number) => `polygon(0 -20px, ${width}px -20px, ${width}px ${y - (width - x) * lag}px, ${x}px ${y}px, 0 ${y - x * lag}px)`;
  document.documentElement.animate({ clipPath: [shape(0), shape(height + far + 20)] }, { duration: 820, easing: "cubic-bezier(0.5, 0.05, 0.4, 1)", pseudoElement: "::view-transition-new(root)" });
  nudgeLine(34);
}
