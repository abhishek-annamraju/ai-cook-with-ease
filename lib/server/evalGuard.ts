import "server-only";
import { isAdmin } from "./admin";
import { allow } from "./rate-limit";

/** /test and its APIs are admin-only (a run spends real money): same passkey as /admin, in a header. */
export function evalGuard(request: Request): Response | null {
  if (!allow(request, "eval", 60)) return Response.json({ error: "Slow down" }, { status: 429 });
  if (!process.env.ADMIN_PASSKEY) return Response.json({ error: "The admin passkey isn't set up on this server. Add ADMIN_PASSKEY and redeploy." }, { status: 503 });
  if (!isAdmin(request)) return Response.json({ error: "Wrong passkey" }, { status: 401 });
  return null;
}

export const evalMaxUsd = () => {
  const n = Number(process.env.EVAL_MAX_USD);
  return Number.isFinite(n) && n > 0 ? n : 1;
};
