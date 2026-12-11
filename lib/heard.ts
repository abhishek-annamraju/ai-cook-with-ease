/**
 * Speech to text "hears" words in pure noise (a clatter becomes "How much salt?", "Agla step."), and those come
 * back unsure. Measured on the speech test fixtures: real commands, even in 5 dB kitchen noise, scored ≥ 0.72;
 * noise scored ≤ 0.50. Below this the phrase is dropped: the cook can say it again; a made-up command can't be undone.
 */
export const MIN_HEARD_CONFIDENCE = 0.6;
export function heardText(j: { text?: string; confidence?: number | null }): string {
  const text = (j.text ?? "").trim().replace(/[.。।]+$/, "");
  if (typeof j.confidence === "number" && j.confidence < MIN_HEARD_CONFIDENCE) return "";
  return text;
}
