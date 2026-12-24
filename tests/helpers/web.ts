import { SafeFetchError, type SafeFetchCode, type SafeResponse } from "@/lib/server/safe-fetch";
import type { Fetcher } from "@/lib/survey/fetcher";

export interface FakeAnswer {
  status?: number;
  headers?: Record<string, string>;
  cookies?: string[];
  body?: string | Buffer;
  /** Pretends that the file is this heavy, without storing it. */
  size?: number;
  redirects?: { to: string; status?: number };
  error?: [SafeFetchCode, string?];
  waitMs?: number;
}

/** A tiny internet in memory. Every address that is not listed answers with 404. */
export function fakeWeb(answers: Record<string, FakeAnswer>): Fetcher & { asked: string[] } {
  const asked: string[] = [];
  const fetcher = async (input: string | URL, options: { method?: string; maxBytes?: number; onAddress?: (address: string, ms: number) => void } = {}): Promise<SafeResponse> => {
    let url = new URL(input).href;
    asked.push(`${options.method ?? "GET"} ${url}`);
    options.onAddress?.("93.184.215.14", 12);
    const redirects: SafeResponse["redirects"] = [];
    let answer = answers[url] ?? { status: 404 };
    while (answer.redirects) {
      redirects.push({ url, status: answer.redirects.status ?? 301 });
      url = new URL(answer.redirects.to, url).href;
      answer = answers[url] ?? { status: 404 };
    }
    if (answer.error) throw new SafeFetchError(...answer.error);
    const full = Buffer.isBuffer(answer.body) ? answer.body : Buffer.from(answer.body ?? "");
    const body = full.subarray(0, options.maxBytes ?? full.length);
    const size = answer.size ?? full.length;
    return {
      url, body, redirects,
      status: answer.status ?? 200,
      statusText: "",
      headers: { "content-type": "text/html; charset=utf-8", ...(answer.size ? { "content-length": String(size) } : {}), ...answer.headers },
      setCookies: answer.cookies ?? [],
      truncated: body.length < size,
      transferBytes: size,
      address: "93.184.215.14",
      httpVersion: "1.1",
      timing: { dns: 12, connect: 20, tls: 30, firstByte: answer.waitMs ?? 180, download: 20, total: (answer.waitMs ?? 180) + 40 },
    };
  };
  return Object.assign(fetcher, { asked });
}

/** The first bytes of a JPEG of a given size. Enough for our reader, and nothing a viewer could show. */
export function jpeg(width: number, height: number): Buffer {
  return Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
}
