/** Numbers the way people say them. */
const digits = new Intl.NumberFormat("en-US");

export const countText = (value: number) => digits.format(Math.round(value));

/** "1 image", "3 images" */
export const count = (amount: number, one: string, many = `${one}s`) => `${countText(amount)} ${amount === 1 ? one : many}`;

export function bytesText(bytes: number): string {
  if (bytes < 1000) return `${Math.round(bytes)} bytes`;
  if (bytes < 10_000) return `${(bytes / 1000).toFixed(1).replace(".0", "")} kB`;
  if (bytes < 1_000_000) return `${countText(bytes / 1000)} kB`;
  return `${(bytes / 1_000_000).toFixed(1).replace(".0", "")} MB`;
}

export const timeText = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace(".0", "")} s`);

/** "3.8", and never "-0.0" */
export const degreesText = (degrees: number) => Math.abs(degrees).toFixed(1);
