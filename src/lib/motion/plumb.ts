import type { PlumbView } from "./plumb-view";

/** There is one plumb line on the page. Parts that want to pluck it do not need to know who owns it. */
let view: PlumbView | null = null;

export function registerLine(next: PlumbView | null) {
  view = next;
}

/** Snaps the line like a chalk line. Resolves when the string is let go, at once if there is no line. */
export const snapLine = () => view?.snap() ?? Promise.resolve();

/** Where the string hangs now, from the left edge of the window. */
export const lineX = () => view?.x;

/** Gives the weight a small push to the side. */
export const nudgeLine = (force: number) => view?.nudge(force);

/** Tells the line that parts of the page have moved. */
export const refreshLine = () => view?.refresh();
