"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { resumeHref, streak, useLibrary, type SavedRecipe } from "@/lib/client/library";
import { searchRecipes, whatICanCook } from "@/lib/search";
import { youtubeThumb } from "@/lib/youtube";
import { NexSays } from "@/components/ui/Nex";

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

  if (!hydrated) return <div className="px-4 py-8" aria-busy="true" />;

  const days = streak(cookDays);
  const inProgress = all.filter((x) => {
    const p = progress[x.recipe.id];
    return p && (p.stepIdx > 0 || (p.stage && p.stage !== "overview"));
  });
  const where = (id: string) => {
    const p = progress[id];
    return p?.stepIdx ? `step ${p.stepIdx + 1}` : p?.stage === "prep" ? "preparing" : p?.stage === "ingredients" ? "gathering" : "cooking";
  };

  const empty = (
    <NexSays mood={tab === "saved" ? "reading" : "unsure"} size={64}>
      <p className="font-bold">{tab === "saved" ? "Nothing saved yet." : "Nothing here yet."}</p>
      <Link href="/" className="btn btn-primary btn-sm mt-2">Add a recipe</Link>
    </NexSays>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1440px] gap-5 px-4 py-6 lg:h-full lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-5">
      <aside className="space-y-4">
        <div>
          <h1 className="font-display text-3xl font-bold">My recipes</h1>
          <p className="text-sm text-muted">On this phone only{days > 0 ? ` · 🔥 ${days}-day streak` : ""}</p>
        </div>

        <div className="flex gap-2 lg:flex-col" role="tablist" aria-label="Which recipes">
          {([["saved", "★ Saved"], ["recent", "🕘 All opened"], ["have", "🧺 What can I cook?"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className="chip lg:!justify-start aria-selected:!bg-foreground aria-selected:!text-surface" onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        {tab === "have" ? (
          <div className="space-y-1">
            <label htmlFor="have" className="block font-semibold">What do you have?</label>
            <input id="have" className="w-full" value={have} onChange={(e) => setHave(e.target.value)} placeholder="paneer, pyaaz, tamatar" autoComplete="off" />
            <p className="text-xs text-muted">Salt, oil and basic masalas assumed.</p>
          </div>
        ) : (
          <div>
            <label htmlFor="q" className="sr-only">Search my recipes</label>
            <input id="q" type="search" className="w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 dal, paneer, mummy wali…" autoComplete="off" />
          </div>
        )}

        {inProgress.length > 0 && (
          <section aria-labelledby="ip-h" className="card p-3">
            <h2 id="ip-h" className="mb-1 text-sm font-bold">Still cooking</h2>
            <ul className="space-y-1 text-sm">
              {inProgress.map((x) => (
                <li key={x.recipe.id}>
                  <Link className="font-semibold text-primary underline" href={resumeHref(x.recipe.id, progress[x.recipe.id])}>
                    {x.customName ?? x.recipe.title} · {where(x.recipe.id)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <section aria-label="Recipes" className="lg:min-h-0 lg:relative lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        {tab === "have" ? (
          !have.trim() ? (
            <p className="text-muted">Type what&rsquo;s in your kitchen.</p>
          ) : !haveMatches.length ? (
            <p>No matches yet.</p>
          ) : (
            <ul className="grid gap-3 xl:grid-cols-2">
              {haveMatches.map((m) => (
                <li key={m.item.recipe.id}>
                  <RecipeRow x={m.item} extra={m.missing.length ? `Need: ${m.missing.slice(0, 4).join(", ")}${m.missing.length > 4 ? "…" : ""}` : "You have it all!"} badge={`${Math.round(m.coverage * 100)}%`} />
                </li>
              ))}
            </ul>
          )
        ) : list.length === 0 ? (
          q ? <p>No match for “{q}”.</p> : empty
        ) : (
          <ul className="grid gap-3 xl:grid-cols-2">
            {list.map((x) => (
              <li key={x.recipe.id}>
                <RecipeRow
                  x={x}
                  actions={
                    <>
                      <button className="btn btn-ghost btn-sm" onClick={() => save(x.recipe.id, !x.saved)} aria-pressed={x.saved} aria-label={x.saved ? "Unsave" : "Save"}>
                        {x.saved ? "★" : "☆"}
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
    </div>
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
          {x.customName ? `${r.title} · ` : ""}{r.creator.name}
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
