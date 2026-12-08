import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isBlockedHost } from "@/lib/safety";

/** SSRF guard: refuses private, loopback, link-local and metadata addresses on every fetch (and each redirect). */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const mapped = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export class FetchBlockedError extends Error {}

export async function safeFetch(rawUrl: string, init: RequestInit = {}, maxBytes = 3_000_000, redirects = 3): Promise<{ url: string; status: number; contentType: string; body: string }> {
  const url = new URL(rawUrl);
  if (!/^https?:$/.test(url.protocol)) throw new FetchBlockedError("protocol");
  if (url.port && !["80", "443"].includes(url.port)) throw new FetchBlockedError("port");
  if (isBlockedHost(url.hostname)) throw new FetchBlockedError("blocked-host");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new FetchBlockedError("private-address");

  const res = await fetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
    headers: { "User-Agent": "GrandmasKitchenBot/0.1 (+recipe reader; respects takedowns)", Accept: "text/html,application/xhtml+xml", ...(init.headers ?? {}) },
  });
  if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
    if (redirects <= 0) throw new FetchBlockedError("too-many-redirects");
    return safeFetch(new URL(res.headers.get("location")!, url).toString(), init, maxBytes, redirects - 1);
  }
  const reader = res.body?.getReader();
  let received = 0;
  const chunks: Uint8Array[] = [];
  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  }
  const body = new TextDecoder().decode(Buffer.concat(chunks));
  return { url: url.toString(), status: res.status, contentType: res.headers.get("content-type") ?? "", body };
}
