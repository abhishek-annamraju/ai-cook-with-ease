"use client";
import type { StreamEvent } from "@/lib/types";

export type ExtractBody =
  | { url: string; retry?: boolean }
  | { text: string; sourceUrl?: string; creatorName?: string; ownRecipe?: boolean }
  | { imageBase64: string; mediaType: string; sourceUrl?: string; creatorName?: string; ownRecipe?: boolean };

/** Reads the NDJSON stream from /api/extract and calls onEvent for every line. */
export async function streamExtract(body: ExtractBody, onEvent: (e: StreamEvent) => void, signal?: AbortSignal) {
  let res: Response;
  try {
    res = await fetch("/api/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch {
    onEvent({ type: "error", code: "internal", message: "You seem to be offline.", hint: "Check your internet and try again." });
    return;
  }
  if (!res.body || !res.headers.get("content-type")?.includes("ndjson")) {
    const j = await res.json().catch(() => null);
    onEvent(j?.type === "error" ? j : { type: "error", code: "internal", message: "Something went wrong.", hint: "Please try again." });
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) {
        try {
          onEvent(JSON.parse(line));
        } catch {
          /* ignore partial line */
        }
      }
    }
  }
}

/** Downscales a photo in the browser before upload (keeps requests small; the photo is never stored). */
export async function fileToBase64(file: File, maxSide = 1600): Promise<{ base64: string; mediaType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  return { base64: dataUrl.split(",")[1], mediaType: "image/jpeg" };
}
