/** Both routes work for our own pages only. Other websites may not spend this server's time through a visitor's browser. */
export const isFromAnotherSite = (headers: Headers) => headers.get("sec-fetch-site") === "cross-site";

/** Reads a small JSON body and returns one text field. Returns null for anything else. */
export async function readField(request: Request, name: string, maxLength = 2048): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > maxLength * 2) return null;
  try {
    const body: unknown = JSON.parse((await request.text()).slice(0, maxLength * 2));
    const value = body && typeof body === "object" ? (body as Record<string, unknown>)[name] : null;
    return typeof value === "string" && value.trim() && value.length <= maxLength ? value.trim() : null;
  } catch {
    return null;
  }
}
