/**
 * Auto hearing learns which language the browser should listen in, from the phrases OpenAI had to re-hear:
 * mostly-Hindi speech → hi-IN; mostly English (or Hinglish, which en-IN writes in Latin letters) → en-IN.
 * It switches only on a clear pattern (3 of the last 4), so one odd phrase changes nothing. Pure.
 */
export type ListenLang = "en-IN" | "hi-IN";

export function nextListenLang(current: ListenLang, hindiShares: number[]): ListenLang {
  const last = hindiShares.slice(-4);
  if (current === "en-IN" && last.filter((x) => x >= 0.7).length >= 3) return "hi-IN";
  if (current === "hi-IN" && last.filter((x) => x <= 0.25).length >= 3) return "en-IN";
  return current;
}
