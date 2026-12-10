"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { qtyText } from "./Qty";
import type { Recipe } from "@/lib/types";

/** Share a link, or a recipe card image (drawn on a canvas — attribution always included). */
export function ShareMenu({ recipe, factor }: { recipe: Recipe; factor: number }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const url = typeof window !== "undefined" ? `${window.location.origin}/r/${recipe.id}` : "";

  async function shareLink() {
    const text = `${recipe.title} — by ${recipe.creator.name}. Cook it step by step with Dadi:`;
    if (navigator.share) {
      try {
        await navigator.share({ title: recipe.title, text, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard?.writeText(`${text} ${url}`);
    setMsg("Link copied!");
  }

  async function shareImage() {
    const blob = await drawCard(recipe, factor, url);
    const file = new File([blob], `${recipe.title.replace(/\W+/g, "-").toLowerCase()}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: recipe.title });
        return;
      } catch {
        /* cancelled */
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setMsg("Image downloaded.");
  }

  return (
    <>
      <button className="btn btn-ghost btn-sm" onClick={() => { setMsg(null); setOpen(true); }}>📤 Share</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Share this recipe">
        <div className="grid gap-2">
          <button className="btn btn-primary" onClick={shareLink} autoFocus>🔗 Share link</button>
          <button className="btn btn-ghost" onClick={shareImage}>🖼 Share as image</button>
          <button className="btn btn-ghost" onClick={() => window.print()}>🖨 Save as PDF</button>
          <p className="text-sm text-muted">The creator&rsquo;s name and link are always included.</p>
          {msg && <p role="status" className="font-semibold">{msg}</p>}
        </div>
      </Dialog>
    </>
  );
}

async function drawCard(r: Recipe, factor: number, url: string): Promise<Blob> {
  const W = 1080;
  const lines = r.ingredients.slice(0, 18);
  const H = 420 + lines.length * 46 + 160;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff7e9";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#b94e2d";
  g.fillRect(0, 0, W, 16);
  g.fillStyle = "#40291e";
  g.font = "800 64px system-ui, sans-serif";
  wrap(g, r.title, 60, 110, W - 120, 70);
  g.font = "600 34px system-ui, sans-serif";
  g.fillStyle = "#6b5140";
  g.fillText(`by ${r.creator.name}`, 60, 270);
  g.font = "700 38px system-ui, sans-serif";
  g.fillStyle = "#40291e";
  g.fillText("Ingredients", 60, 350);
  g.font = "400 32px system-ui, sans-serif";
  lines.forEach((ing, i) => {
    const y = 410 + i * 46;
    const q = qtyText(ing, factor, "indian");
    const est = ing.source === "ai_estimated" || ing.source === "estimated_vague";
    g.fillStyle = "#40291e";
    g.fillText(`${ing.icon ?? "•"}  ${ing.nameEn}`, 60, y);
    g.fillStyle = est ? "#8a5a12" : ing.source === "unknown" ? "#a8321f" : "#68764f";
    g.fillText(`${est ? "≈ " : ""}${q}`, 700, y);
  });
  g.fillStyle = "#6b5140";
  g.font = "400 26px system-ui, sans-serif";
  g.fillText("≈ = estimate · Original: " + r.sourceUrl.slice(0, 60), 60, H - 100);
  g.fillText("Cook it with Dadi: " + url, 60, H - 60);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) {
      g.fillText(line, x, yy);
      line = w;
      yy += lh;
      if (yy > y + lh) break;
    } else line = t;
  }
  g.fillText(line, x, yy);
}
