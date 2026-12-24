/** The address bar is part of the tool: /?url=example.com runs a survey, and the back button goes back to the first screen. */
export interface Wish {
  url: string;
  isSample: boolean;
}

export function readWish(search: string): Wish {
  const query = new URLSearchParams(search);
  return { url: (query.get("url") ?? "").trim().slice(0, 2000), isSample: query.has("sample") };
}

/** Short and readable: "/?url=example.com" instead of "/?url=https%3A%2F%2Fexample.com%2F". */
export function wishPath({ url, isSample = false }: Partial<Wish>): string {
  if (isSample) return "/?sample";
  if (!url) return "/";
  const tidy = url.replace(/^https:\/\//, "").replace(/^([^/?#]+)\/$/, "$1");
  return `/?url=${encodeURIComponent(tidy).replace(/%2F/g, "/").replace(/%3A/g, ":")}`;
}
