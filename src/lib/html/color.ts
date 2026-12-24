/** Colour maths for the few checks that need it: contrast and "is this violet". */
export interface Rgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

const NAMES: Record<string, string> = {
  white: "#fff", black: "#000", red: "#f00", yellow: "#ff0", lime: "#0f0", aqua: "#0ff", cyan: "#0ff", blue: "#00f", fuchsia: "#f0f", magenta: "#f0f",
  gray: "#808080", grey: "#808080", silver: "#c0c0c0", maroon: "#800000", olive: "#808000", green: "#008000", teal: "#008080", navy: "#000080", purple: "#800080",
  orange: "#ffa500", pink: "#ffc0cb", lightgray: "#d3d3d3", lightgrey: "#d3d3d3", darkgray: "#a9a9a9", darkgrey: "#a9a9a9", whitesmoke: "#f5f5f5",
  indigo: "#4b0082", violet: "#ee82ee", blueviolet: "#8a2be2", rebeccapurple: "#663399", mediumpurple: "#9370db", darkviolet: "#9400d3", slateblue: "#6a5acd",
};

const clamp = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

function fromHsl(h: number, s: number, l: number, a: number): Rgb {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const part = (offset: number) => {
    const k = (offset + h / 30) % 12;
    return clamp((l - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return { r: part(0), g: part(8), b: part(4), a };
}

/** Oklch is what Tailwind 4 writes. Converted through Oklab with the published matrices. */
function fromOklch(l: number, c: number, h: number, a: number): Rgb {
  const angle = (h * Math.PI) / 180;
  const [x, y] = [c * Math.cos(angle), c * Math.sin(angle)];
  const [long, medium, short] = [l + 0.3963377774 * x + 0.2158037573 * y, l - 0.1055613458 * x - 0.0638541728 * y, l - 0.0894841775 * x - 1.291485548 * y].map((v) => v ** 3);
  const encode = (v: number) => clamp((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
  return {
    r: encode(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    g: encode(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    b: encode(-0.0041960863 * long - 0.7034186147 * medium + 1.7076147010 * short),
    a,
  };
}

export function parseColor(input: string): Rgb | null {
  const value = input.trim().toLowerCase();
  const hex = (NAMES[value] ?? value).match(/^#([0-9a-f]{3,8})$/)?.[1];
  if (hex && hex.length !== 5 && hex.length !== 7) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    const at = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) / 255 : 1 };
  }
  const call = value.match(/^(rgba?|hsla?|oklch)\(([^)]+)\)$/);
  if (!call) return null;
  const parts = call[2].split(/[\s,/]+/).filter(Boolean);
  const number = (i: number, of = 1) => (parts[i]?.endsWith("%") ? (parseFloat(parts[i]) / 100) * of : parseFloat(parts[i] ?? "NaN"));
  const alpha = parts[3] === undefined ? 1 : number(3);
  const main = [number(0, call[1].startsWith("rgb") ? 255 : 1), number(1, call[1].startsWith("rgb") ? 255 : call[1] === "oklch" ? 0.4 : 1), number(2, call[1].startsWith("rgb") ? 255 : 1)];
  if ([...main, alpha].some(Number.isNaN)) return null;
  if (call[1].startsWith("rgb")) return { r: clamp(main[0]), g: clamp(main[1]), b: clamp(main[2]), a: alpha };
  if (call[1] === "oklch") return fromOklch(main[0], main[1], main[2], alpha);
  return fromHsl(((main[0] % 360) + 360) % 360, main[1], main[2], alpha);
}

function luminance({ r, g, b }: Rgb): number {
  const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Violet, indigo or purple with real colour in it, the hues that template gradients are made of. */
export function isViolet({ r, g, b, a }: Rgb): boolean {
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (a < 0.15 || max - min < 60) return false;
  const hue = max === r ? ((g - b) / (max - min)) * 60 : max === g ? (2 + (b - r) / (max - min)) * 60 : (4 + (r - g) / (max - min)) * 60;
  const degrees = (hue + 360) % 360;
  // Pure blue sits next to indigo on the colour wheel, but has no red in it.
  return degrees >= 236 && degrees <= 295 && r >= 55;
}
