/**
 * What YouTube's player status really means. "Login required" is NOT the same as private: from cloud servers
 * YouTube often answers "Sign in to confirm you're not a bot" for public videos. Only an explicit "private"
 * reason means private. Pure.
 */
export type Playability = "ok" | "private" | "removed" | "age_restricted" | "blocked" | "unknown";

export function playabilityOf(status: string | undefined, reasonRaw: string | undefined): Playability {
  const reason = (reasonRaw ?? "").toLowerCase();
  if (status === "OK") return "ok";
  if (status === "LOGIN_REQUIRED" && reason.includes("private")) return "private";
  if (status === "LOGIN_REQUIRED" && /\bage\b|inappropriate|confirm your age/.test(reason)) return "age_restricted";
  if (status === "LOGIN_REQUIRED" || /not a bot|confirm you|unusual traffic/.test(reason)) return "blocked";
  if (status === "ERROR" || status === "UNPLAYABLE") return "removed";
  return "unknown";
}
