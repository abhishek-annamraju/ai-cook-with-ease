import "server-only";
import { timingSafeEqual } from "node:crypto";

/** True when the request carries the admin passkey (header only — never in a URL, so it stays out of logs). */
export function isAdmin(request: Request, header = "x-admin-passkey"): boolean {
  const want = process.env.ADMIN_PASSKEY ?? "";
  const given = request.headers.get(header) ?? "";
  if (!want || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}
