import tls from "node:tls";
import type { TlsFact } from "@/lib/survey/facts";
import { guardedLookup, isPublicAddress } from "./safe-fetch";

/**
 * Asks a server which HTTP version it would speak and when its certificate runs out. Only the
 * greeting is exchanged, no page is requested. Returns null when the server does not cooperate.
 */
export function probeTls(host: string, timeoutMs = 5000): Promise<TlsFact | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (fact: TlsFact | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(fact);
    };
    const socket = tls.connect({ host, port: 443, servername: host, ALPNProtocols: ["h2", "http/1.1"], lookup: guardedLookup(isPublicAddress) }, () => {
      const certificate = socket.getPeerCertificate();
      const issuer = certificate.issuer?.O ?? certificate.issuer?.CN ?? "";
      finish({
        protocol: socket.alpnProtocol || "http/1.1",
        version: socket.getProtocol() ?? "",
        validFrom: Date.parse(certificate.valid_from),
        validTo: Date.parse(certificate.valid_to),
        issuer: Array.isArray(issuer) ? issuer[0] : issuer,
      });
    });
    const timer = setTimeout(() => finish(null), timeoutMs);
    socket.on("error", () => finish(null));
  });
}
