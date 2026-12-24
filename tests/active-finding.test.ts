import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActiveFinding } from "@/lib/app/active-finding";

describe("the finding under the pointer", () => {
  let scroll: () => void = () => undefined;
  const watched = () => {
    const active = new ActiveFinding();
    const listener = vi.fn();
    const stop = active.subscribe(listener);
    return { active, listener, stop };
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("addEventListener", (_: string, work: () => void) => (scroll = work));
    vi.stubGlobal("removeEventListener", () => (scroll = () => undefined));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("lights up at once when the pointer goes from row to row", () => {
    const { active, listener } = watched();
    for (const id of ["a", null, "b"]) active.point(id);
    expect(active.get()).toBe("b");
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("waits while the page scrolls and rows only pass below the pointer", () => {
    const { active, listener, stop } = watched();
    for (const id of ["a", null, "b", null, "c"]) {
      scroll();
      active.point(id);
      vi.advanceTimersByTime(60);
    }
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(active.get()).toBe("c");
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    active.show(null);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
