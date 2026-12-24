import { beforeAll, describe, expect, it } from "vitest";
import { Cut } from "@/lib/motion/cut";
import { hangAt } from "@/lib/motion/sheet";
import { PlumbLine } from "@/lib/motion/line";
import { Spring } from "@/lib/motion/spring";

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
        if (Math.sign(before - 500) !== Math.sign(it.bob.x - 500)) crossings.push(time);
        before = it.bob.x;
      });
      expect(crossings[2] - crossings[0]).toBeGreaterThan(1.9);
      expect(crossings[2] - crossings[0]).toBeLessThan(2.4);
      run(it, 14);
      expect(it.isStill).toBe(true);
    }
  });

  it("keeps a wide swing going, but lets a small one end soon and exactly below its nail", () => {
    for (const [force, most] of [[90, 2.4], [180, 3.4], [300, 4.4]]) {
      const it = line();
      it.push(force);
      let asleep = 0;
      run(it, 8, (time) => {
        if (!it.isStill) asleep = time;
      });
      expect(asleep).toBeGreaterThan(1);
      expect(asleep).toBeLessThan(most);
      expect(it.bob.x).toBeCloseTo(500, 2);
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

  it("stays straight while the nail moves and the string gets longer, but not when the weight is lifted", () => {
    const it = line();
    const bend = () => {
      const [shape, slope] = [it.shape(), (it.bob.x - it.pivot.x) / (it.bob.y - it.pivot.y)];
      return Math.max(...shape.map(({ x, y }) => Math.abs(x - it.pivot.x - slope * (y - it.pivot.y))));
    };
    it.goal = 650;
    run(it, 2, (time) => {
      if (time < 0.6) it.push((Math.sign(it.velocity.x) || 1) * 12);
      it.reel(it.length + (715 - it.length) * 0.14);
      expect(bend()).toBeLessThan(0.5);
    });
    expect(Math.hypot(it.bob.x - it.pivot.x, it.bob.y)).toBeCloseTo(715, 0);
    it.carry({ x: it.bob.x, y: 500 });
    run(it, 0.4);
    expect(bend()).toBeGreaterThan(80);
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

describe("the cut along the string", () => {
  const box = { left: 0, top: 100, bottom: 900, width: 1200, height: 800 } as DOMRect;
  /** A string from the top edge to a weight at 720, that ends "aside" pixels to the right. */
  const string = (aside: number, bend = 0) => Array.from({ length: 25 }, (_, i) => ({ x: 500.3 + (aside * i) / 24 + bend * Math.sin((Math.PI * i) / 24), y: i * 30 }));
  const cut = () => {
    const [back, layer] = [{ style: {} as CSSStyleDeclaration }, { style: {} as CSSStyleDeclaration }];
    const it = new Cut({ ...layer, firstElementChild: back, parentElement: { getBoundingClientRect: () => box } } as unknown as HTMLElement);
    return (points: { x: number; y: number }[]) => {
      it.look();
      it.along(points, 900);
      return { layer: { ...layer.style }, back: { ...back.style } };
    };
  };
  /** The place of a point from inside a box that was moved with a matrix from CSS. */
  const place = (matrix: string, x: number, y: number) => {
    const [, , slant, , start] = (matrix.match(/-?[\d.]+/g) ?? []).map(Number);
    return x + slant * y + start;
  };
  beforeAll(() => void Object.assign(globalThis, { devicePixelRatio: 1, DOMRect: class {} }));

  it("lays the edge of the box along a swinging string and leaves the content where it is", () => {
    for (const aside of [-240, -31, 72, 310]) {
      const { layer, back } = cut()(string(aside));
      expect(layer.clipPath).toBe("none");
      for (const y of [120, 400, 860]) {
        expect(place(layer.transform, 0, y - box.top)).toBeCloseTo(500.3 + (aside * y) / 720, 1);
        expect(place(layer.transform, place(back.transform, 333, y - box.top), y - box.top)).toBeCloseTo(333, 5);
      }
    }
  });

  it("is an upright edge on a whole pixel when the string rests", () => {
    const { layer, back } = cut()(string(0.2));
    expect([layer.transform, back.transform].map((matrix) => place(matrix, 0, 700))).toEqual([500, -500]);
  });

  it("stays where it is while the string covers the difference", () => {
    const along = cut();
    const before = along(string(72)).layer.transform;
    expect(along(string(72.4)).layer.transform).toBe(before);
    expect(along(string(74)).layer.transform).not.toBe(before);
  });

  it("follows a plucked string with a path", () => {
    const { layer, back } = cut()(string(0, 20));
    expect([layer.transform, back.transform]).toEqual(["none", "none"]);
    expect(layer.clipPath).toMatch(/^polygon\(500\.3px/);
  });
});

describe("a movement that is worked out first", () => {
  it("is the same as the one that happens, goes too far once and ends at the goal", () => {
    const spring = new Spring(0, 26, 3.4, 4);
    const way = spring.rehearse(1 / 30, 0.012);
    expect(spring.value).toBe(0);
    for (let i = 0; i < 30; i++) spring.advance(1 / 30);
    expect(way[30]).toBeCloseTo(spring.value, 2);
    expect(Math.max(...way)).toBeGreaterThan(4.8);
    expect(way.at(-1)).toBe(4);
    expect(way.length / 30).toBeLessThan(4.2);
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
