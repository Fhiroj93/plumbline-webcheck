import { site } from "@/config/site";
import { safeFetch, type SafeFetchOptions, type SafeResponse } from "@/lib/server/safe-fetch";

/** Says honestly who is asking and where to read more, so site owners can recognise or block us. */
export const USER_AGENT = `Mozilla/5.0 (compatible; Plumbline/1.0; +${site.repo})`;

/** One function for every request of a survey. Tests replace it with saved answers. */
export type Fetcher = (url: string | URL, options?: SafeFetchOptions) => Promise<SafeResponse>;

export function createFetcher(signal: AbortSignal): Fetcher {
  return (url, options = {}) =>
    safeFetch(url, {
      timeoutMs: 6000,
      ...options,
      signal,
      headers: { "user-agent": USER_AGENT, "accept-language": "en;q=0.9, *;q=0.5", accept: "*/*", ...options.headers },
    });
}

/** Works through a list with a few workers at a time, so we never flood the site we are checking. */
export async function inTurns<T>(items: T[], workers: number, work: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      await work(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, worker));
}

/** The part of a host name that belongs to the owner, as far as we can tell without a list of all endings. */
export const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

export function isSameSite(a: URL, b: URL): boolean {
  const [x, y] = [bareHost(a.hostname), bareHost(b.hostname)];
  return x === y || x.endsWith(`.${y}`) || y.endsWith(`.${x}`);
}
