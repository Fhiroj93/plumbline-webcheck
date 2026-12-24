/** One JSON value per line. The browser can show every line the moment it arrives. */
export function ndjsonResponse<T>(work: (emit: (item: T) => void, signal: AbortSignal) => Promise<void>, visitorLeft: AbortSignal): Response {
  const stop = new AbortController();
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let isOpen = true;
      const emit = (item: T) => {
        if (!isOpen) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(item)}\n`));
        } catch {
          // The visitor closed the page. There is nobody left to write to.
          isOpen = false;
        }
      };
      await work(emit, AbortSignal.any([stop.signal, visitorLeft]));
      if (isOpen) controller.close();
      isOpen = false;
    },
    cancel() {
      stop.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      // "no-transform" and the last header stop proxies from collecting the lines and sending them all at the end.
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
