import { useSyncExternalStore } from "react";

/** For this many milliseconds after a scroll, the rows below the pointer are only passing. */
const PASSING = 150;

/**
 * The finding that the pointer or the keyboard is on. Its row and its sign on the drawing light up together.
 *
 * This is not state of the stage, because the stage draws the whole page again when its state changes.
 * Only the rows and signs that are concerned read it.
 */
export class ActiveFinding {
  private id: string | null = null;
  private scrolled = -Infinity;
  private timer = 0;
  private readonly listeners = new Set<() => void>();
  private readonly noteScroll = () => {
    this.scrolled = performance.now();
  };

  readonly subscribe = (listener: () => void) => {
    if (!this.listeners.size) addEventListener("scroll", this.noteScroll, { passive: true });
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) removeEventListener("scroll", this.noteScroll);
    };
  };

  readonly get = () => this.id;

  show(id: string | null) {
    clearTimeout(this.timer);
    if (id === this.id) return;
    this.id = id;
    for (const listener of this.listeners) listener();
  }

  /** For the pointer. While the page scrolls we wait until one of the rows stays below it. */
  point(id: string | null) {
    clearTimeout(this.timer);
    if (performance.now() - this.scrolled < PASSING) this.timer = window.setTimeout(() => this.show(id), PASSING);
    else this.show(id);
  }
}

export const useIsActive = (active: ActiveFinding, id: string) =>
  useSyncExternalStore(
    active.subscribe,
    () => active.get() === id,
    () => false,
  );

export const useActiveId = (active: ActiveFinding) => useSyncExternalStore(active.subscribe, active.get, () => null);
