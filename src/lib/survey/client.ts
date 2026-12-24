import type { Failure, SurveyEvent } from "./types";

/** Reads text line by line. A line can arrive in pieces, so the unfinished end waits for the next piece. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream() as TransformStream<Uint8Array, string>).getReader();
  let rest = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop() ?? "";
      yield* lines.filter(Boolean);
    }
    if (rest.trim()) yield rest;
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

const CONNECTION_LOST: Failure = {
  code: "offline",
  title: "The connection broke",
  message: "We lost the connection to our server before the survey was finished.",
  next: ["Check your internet connection, then try again."],
};

function parseEvent(line: string): SurveyEvent | null {
  try {
    return JSON.parse(line) as SurveyEvent;
  } catch {
    return null;
  }
}

/** Asks our server for a survey and passes every event on. Always ends with "report" or "failed", unless it was cancelled. */
export async function requestSurvey(address: string, onEvent: (event: SurveyEvent) => void, signal: AbortSignal, request: typeof fetch = fetch): Promise<void> {
  let isFinished = false;
  try {
    const response = await request("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: address }), signal });
    if (response.body) {
      for await (const line of readLines(response.body)) {
        const event = parseEvent(line);
        if (!event || signal.aborted) continue;
        isFinished ||= event.type === "report" || event.type === "failed";
        onEvent(event);
      }
    }
  } catch {
    // Reported below, unless the visitor stopped it.
  }
  if (!isFinished && !signal.aborted) onEvent({ type: "failed", failure: CONNECTION_LOST });
}
