"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { streak, useLibrary, type SavedRecipe } from "@/lib/client/library";
import { searchRecipes, whatICanCook } from "@/lib/search";
import { youtubeThumb } from "@/lib/youtube";
import { DadiSays } from "@/components/ui/Dadi";

type Tab = "saved" | "recent" | "have";

/** The cook's own notebook: saved + recently viewed, search in any language, and "what can I cook with what I have". */
export function Library() {
  const hydrated = useHydrated();
  const items = useLibrary((s) => s.items);
  const progress = useLibrary((s) => s.progress);
  const cookDays = useLibrary((s) => s.cookDays);
  const save = useLibrary((s) => s.save);
  const remove = useLibrary((s) => s.remove);
  const [tab, setTab] = useState<Tab>("saved");
  const [q, setQ] = useState("");
  const [have, setHave] = useState("");

  const all = useMemo(() => Object.values(items).sort((a, b) => (b.lastCookedAt ?? b.savedAt).localeCompare(a.lastCookedAt ?? a.savedAt)), [items]);
  const list = useMemo(() => {
    const base = tab === "saved" ? all.filter((x) => x.saved) : all;
    return searchRecipes(base, q);
  }, [all, tab, q]);
  const haveMatches = useMemo(() => whatICanCook(all, have.split(/[,،\n]+|\s+and\s+|\s+aur\s+/i).map((s) => s.trim()).filter(Boolean)), [all, have]);

  if (!hydrated) return <main className="mx-auto max-w-3xl px-4 py-8" aria-busy="true" />;

  const days = streak(cookDays);
  const inProgress = all.filter((x) => progress[x.recipe.id]?.stepIdx);

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-display text-3xl font-bold">My recipes</h1>
        {days > 0 && <p className="chip" aria-label={`Cooking streak: ${days} days`}>🔥 {days}-day cooking streak</p>}
      </div>
      <p className="text-sm text-muted">Saved on this phone only. No account needed.</p>

      {inProgress.length > 0 && (
        <section aria-labelledby="ip-h" className="card p-4">
          <h2 id="ip-h" className="mb-2 font-bold">Still cooking</h2>
          <ul className="space-y-1">
            {inProgress.map((x) => (
              <li key={x.recipe.id}>
                <Link className="font-semibold text-primary underline" href={`/r/${x.recipe.id}/cook`}>
                  {x.customName ?? x.recipe.title} — continue from step {(progress[x.recipe.id]?.stepIdx ?? 0) + 1}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex gap-2" role="tablist" aria-label="Which recipes">
        {([["saved", "Saved"], ["recent", "Everything I opened"], ["have", "What can I cook?"]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className="chip aria-selected:!bg-foreground aria-selected:!text-surface" onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "have" ? (
        <section className="space-y-3">
          <label htmlFor="have" className="block font-semibold">What do you have in the kitchen?</label>
          <input id="have" className="w-full" value={have} onChange={(e) => setHave(e.target.value)} placeholder="e.g. paneer, pyaaz, tamatar" autoComplete="off" />
          <p className="text-sm text-muted">I assume salt, oil, haldi, jeera and the usual masalas are in your dabba.</p>
          {have.trim() && !haveMatches.length && <p>Nothing in your notebook uses those yet, beta.</p>}
          <ul className="space-y-2">
            {haveMatches.map((m) => (
              <li key={m.item.recipe.id}>
                <RecipeRow x={m.item} extra={m.missing.length ? `Need: ${m.missing.slice(0, 5).join(", ")}${m.missing.length > 5 ? "…" : ""}` : "You have everything!"} badge={`${Math.round(m.coverage * 100)}%`} />
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="space-y-3">
          <label htmlFor="q" className="sr-only">Search my recipes</label>
          <input id="q" type="search" className="w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: dal, paneer, mummy wali, jeera…" autoComplete="off" />
          {list.length === 0 ? (
            q ? (
              <p>No recipe matches “{q}”.</p>
            ) : (
              <DadiSays mood="playful">
                <p className="font-bold">{tab === "saved" ? "Your notebook is empty, beta." : "Nothing here yet."}</p>
                <p className="text-muted">Paste a recipe video link on the home page. When you cook it, it&rsquo;s saved here.</p>
                <Link href="/" className="btn btn-primary btn-sm mt-2">Add a recipe</Link>
              </DadiSays>
            )
          ) : (
            <ul className="space-y-2">
              {list.map((x) => (
                <li key={x.recipe.id}>
                  <RecipeRow
                    x={x}
                    actions={
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => save(x.recipe.id, !x.saved)} aria-pressed={x.saved}>
                          {x.saved ? "★ Saved" : "☆ Save"}
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={() => confirm(`Remove “${x.customName ?? x.recipe.title}” from this phone?`) && remove(x.recipe.id)} aria-label={`Remove ${x.customName ?? x.recipe.title}`}>
                          🗑
                        </button>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

function RecipeRow({ x, extra, badge, actions }: { x: SavedRecipe; extra?: string; badge?: string; actions?: React.ReactNode }) {
  const r = x.recipe;
  const thumb = x.cookedPhoto ?? r.thumbnailUrl ?? (r.videoId ? youtubeThumb(r.videoId) : null);
  return (
    <div className="card flex items-center gap-3 p-3">
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />
      ) : (
        <span aria-hidden className="grid h-16 w-20 shrink-0 place-items-center rounded-xl bg-surface-2 text-2xl">🍲</span>
      )}
      <div className="min-w-0 flex-1">
        <Link href={`/r/${r.id}`} className="block truncate font-bold hover:underline">{x.customName ?? r.title}</Link>
        <p className="truncate text-sm text-muted">
          {x.customName ? `${r.title} · ` : ""}by {r.creator.name}
          {x.rating ? ` · ${"★".repeat(x.rating)}` : ""}
          {x.cookedCount ? ` · cooked ${x.cookedCount}×` : ""}
        </p>
        {extra && <p className="text-sm">{extra}</p>}
      </div>
      {badge && <span className="chip shrink-0">{badge}</span>}
      {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
    </div>
  );
}
