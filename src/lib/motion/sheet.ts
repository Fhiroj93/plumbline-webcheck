/**
 * What the plumb line needs to know about the page: where it may hang, which fields it crosses, and
 * which parts are cut along it. Everything is read from data attributes, so a section only has to
 * say what it is:
 *
 *   data-band            a field that spans the window. The string takes its colour from it.
 *   data-hang            an empty element at the place where the string should hang in this section.
 *   data-split           a box that shows its content only to the right of the string, see Beyond.tsx.
 *   data-ground          the top edge of the ground. The weight comes to rest on it.
 */
export interface Band {
  top: number;
  bottom: number;
  string: string;
  /** Colours of the dust to the left and to the right of the string. */
  dust: [string, string];
}

export interface Hang {
  x: number;
  top: number;
  bottom: number;
  /** Shorter strings, for sections where the weight would be in the way. 1 is the usual length. */
  reach: number;
}

export interface Sheet {
  bands: Band[];
  hangs: Hang[];
  splits: HTMLElement[];
  ground: number | null;
}

const color = (style: CSSStyleDeclaration, name: string) => style.getPropertyValue(name).trim();

export function readSheet(root: Document = document): Sheet {
  const scroll = window.scrollY;
  const boxOf = (el: Element) => {
    const box = el.getBoundingClientRect();
    return { left: box.left, top: box.top + scroll, bottom: box.bottom + scroll, width: box.width, height: box.height };
  };
  const all = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const ground = root.querySelector("[data-ground]");

  return {
    bands: all("[data-band]").map((el) => {
      const style = getComputedStyle(el);
      const line = color(style, "--string");
      return { ...boxOf(el), string: line, dust: [color(style, "--dust-left") || line, color(style, "--dust-right") || line] };
    }),
    hangs: all("[data-hang]").map((el) => {
      const section = boxOf(el.closest("[data-band]") ?? el);
      return { x: el.getBoundingClientRect().left, top: section.top, bottom: section.bottom, reach: Number(el.dataset.hang) || 1 };
    }),
    splits: all("[data-split]"),
    ground: ground ? boxOf(ground).top : null,
  };
}

/** The section at a height of the page decides where the string hangs. A section inside another one comes later in the list, and it wins. */
export function hangAt(hangs: Hang[], y: number): Hang | undefined {
  return hangs.findLast((hang) => y >= hang.top && y < hang.bottom) ?? (hangs.length && y >= hangs[hangs.length - 1].bottom ? hangs[hangs.length - 1] : hangs[0]);
}
