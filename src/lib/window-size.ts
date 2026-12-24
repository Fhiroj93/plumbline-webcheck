/** The size of the window as an external store for React. The same object is returned until the size changes. */
export interface WindowSize {
  width: number;
  height: number;
}

let known: WindowSize = { width: 0, height: 0 };

export function windowSize(): WindowSize {
  const width = document.documentElement.clientWidth;
  // On phones the height changes while the address bar slides away. Type must not jump because of that.
  const isBarOnly = width === known.width && width < 704 && Math.abs(innerHeight - known.height) < 180;
  if (width !== known.width || (!isBarOnly && innerHeight !== known.height)) known = { width, height: innerHeight };
  return known;
}

export function subscribeToSize(listener: () => void): () => void {
  addEventListener("resize", listener);
  return () => removeEventListener("resize", listener);
}
