import { prefersCalm } from "./spring";

/** Speeds up fast and settles softly. The same curve for everything that slides to a new place. */
export const GLIDE = "cubic-bezier(0.22, 0.9, 0.28, 1)";

/**
 * Runs a change that moves things around, then lets them slide to their new places instead of
 * jumping there. The change has to be finished when the function returns: use flushSync in React.
 */
export function glide(items: Iterable<Element>, change: () => void) {
  if (prefersCalm()) return change();
  const before = new Map([...items].map((el) => [el, el.getBoundingClientRect().top]));
  change();
  for (const [el, top] of before) {
    if (!el.isConnected) continue;
    const now = el.getBoundingClientRect().top;
    const moved = top - now;
    if (Math.abs(moved) < 1 || (now > innerHeight && top > innerHeight) || (now < -400 && top < -400)) continue;
    el.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: 340, easing: GLIDE });
  }
}
