import { describe, expect, it } from "vitest";
import { hangAt } from "@/lib/motion/sheet";
import { PlumbLine } from "@/lib/motion/line";

const line = (length = 700) => {
  const it = new PlumbLine();
  it.hang(500, length);
  return it;
};
const run = (it: PlumbLine, seconds: number, each?: (time: number) => void) => {
  for (let time = 0; time < seconds; time += 1 / 60) {
    it.advance(1 / 60);
    each?.(time);
  }
};

describe("the plumb line", () => {
  it("hangs still when nobody touches it", () => {
    const it = line();
    run(it, 2);
    expect(it.isStill).toBe(true);
    expect(it.bob.x).toBeCloseTo(500, 3);
    expect(it.bob.y).toBeCloseTo(700, 1);
  });

  it("swings with the same period whatever its length, and comes to rest", () => {
    for (const length of [420, 700, 980]) {
      const it = line(length);
      it.push(300);
      const crossings: number[] = [];
      let before = it.bob.x;
      run(it, 5, (time) => {
        if (before < 500 && it.bob.x >= 500) crossings.push(time);
        before = it.bob.x;
      });
      expect(crossings[1] - crossings[0]).toBeGreaterThan(1.9);
      expect(crossings[1] - crossings[0]).toBeLessThan(2.4);
      run(it, 14);
      expect(it.isStill).toBe(true);
    }
  });

  it("never gets longer than its string, however hard it is thrown", () => {
    const it = line();
    it.carry({ x: 900, y: 200 });
    run(it, 0.5);
    it.carry(null, { x: 9000, y: -9000 });
    run(it, 6, () => expect(Math.hypot(it.bob.x - it.pivot.x, it.bob.y)).toBeLessThan(700.5));
  });

  it("is caught by the string when it falls", () => {
    const it = line();
    it.drop();
    let lowest = 0;
    let rebound = 0;
    run(it, 1.2, () => {
      lowest = Math.max(lowest, it.bob.y);
      if (lowest > 690) rebound = Math.max(rebound, lowest - it.bob.y);
    });
    expect(lowest).toBeGreaterThan(690);
    expect(rebound).toBeGreaterThan(8);
    expect(rebound).toBeLessThan(120);
  });

  it("sings after it was plucked and falls silent within two seconds or so", () => {
    const it = line();
    it.hold(0.4, 30);
    run(it, 0.2);
    expect(it.wave[16]).toBe(30);
    it.hold(null);
    let changes = 0;
    let before = 1;
    run(it, 0.5, () => {
      if (Math.sign(it.wave[20]) !== before) changes++;
      before = Math.sign(it.wave[20]);
    });
    expect(changes).toBeGreaterThan(3);
    run(it, 3);
    expect(it.isStill).toBe(true);
  });

  it("takes the weight along when the nail moves, a little later", () => {
    const it = line();
    it.goal = 800;
    run(it, 0.3);
    expect(it.pivot.x).toBeGreaterThan(it.bob.x);
    run(it, 20);
    expect(it.bob.x).toBeCloseTo(800, 0);
  });

  it("gives a drawing that starts at the nail and ends at the weight", () => {
    const it = line();
    it.push(200);
    run(it, 0.4);
    const shape = it.shape(24);
    expect(shape).toHaveLength(25);
    expect(shape[0]).toEqual({ x: it.pivot.x, y: 0 });
    expect(shape[24].x).toBeCloseTo(it.bob.x);
    for (const point of shape) expect(Number.isFinite(point.x + point.y)).toBe(true);
  });

  it("stays calm after the tab was asleep for an hour", () => {
    const it = line();
    it.push(400);
    it.advance(3600);
    run(it, 1);
    expect(Math.abs(it.bob.x - 500)).toBeLessThan(400);
  });
});

describe("where the string hangs", () => {
  const stage = { x: 187, top: 0, bottom: 3000, reach: 0.98 };
  const findings = { x: 371, top: 800, bottom: 3000, reach: 1 };
  const speed = { x: 340, top: 3000, bottom: 4600, reach: 0.94 };

  it("lets the section inside another one decide", () => {
    const hangs = [stage, findings, speed];
    expect(hangAt(hangs, 400)).toBe(stage);
    expect(hangAt(hangs, 1200)).toBe(findings);
    expect(hangAt(hangs, 3000)).toBe(speed);
  });

  it("stays with the first or the last section outside of all of them", () => {
    expect(hangAt([findings, speed], 10)).toBe(findings);
    expect(hangAt([findings, speed], 9000)).toBe(speed);
    expect(hangAt([], 5)).toBeUndefined();
  });
});
