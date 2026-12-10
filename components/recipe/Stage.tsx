"use client";
import Link from "next/link";
import clsx from "clsx";
import { DadiSays } from "@/components/ui/Dadi";
import type { RecipeStage } from "@/lib/client/library";
import type { RecipeFlow } from "./useRecipeFlow";

export const STAGES: Array<{ key: RecipeStage; label: string; href: (id: string) => string }> = [
  { key: "overview", label: "Overview", href: (id) => `/r/${id}` },
  { key: "ingredients", label: "Ingredients", href: (id) => `/r/${id}/ingredients` },
  { key: "prep", label: "Prepare", href: (id) => `/r/${id}/prep` },
  { key: "cook", label: "Cook", href: (id) => `/r/${id}/cook` },
];

/** 1 Overview · 2 Ingredients · 3 Prepare · 4 Cook — where you are, and a way back to any stage. */
export function StageNav({ id, current, onGo }: { id: string; current: RecipeStage; onGo?: (s: RecipeStage) => void }) {
  const at = STAGES.findIndex((s) => s.key === current);
  return (
    <nav aria-label="Recipe stages" className="print:hidden">
      <ol className="flex items-center gap-1 sm:gap-2">
        {STAGES.map((s, i) => {
          const state = i < at ? "done" : i === at ? "current" : "next";
          return (
            <li key={s.key} className="flex flex-1 items-center gap-1 sm:gap-2">
              <Link
                href={s.href(id)}
                onClick={() => onGo?.(s.key)}
                aria-current={state === "current" ? "step" : undefined}
                className={clsx("flex min-h-[44px] items-center gap-2 rounded-full px-1.5 py-1 sm:px-2", state === "current" ? "font-bold" : "text-muted hover:text-foreground")}
              >
                <span
                  aria-hidden
                  className={clsx(
                    "grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                    state === "current" && "bg-primary text-white",
                    state === "done" && "bg-leaf-soft text-leaf",
                    state === "next" && "border-2 border-border",
                  )}
                >
                  {state === "done" ? "✓" : i + 1}
                </span>
                <span className={clsx("text-sm", state !== "current" && "hidden sm:inline")}>
                  <span className="sr-only">Stage {i + 1}: </span>
                  {s.label}
                  {state === "done" && <span className="sr-only"> (done)</span>}
                </span>
              </Link>
              {i < STAGES.length - 1 && <span aria-hidden className={clsx("h-0.5 flex-1 rounded", i < at ? "bg-leaf" : "bg-border")} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Back / Next for the guided flow. Fixed at the bottom on phones; part of the page on wide screens. */
export function StageFooter({
  back,
  next,
  onNext,
  onBack,
  hint,
}: {
  back?: { href: string; label: string };
  next: { href: string; label: string; tour?: string };
  onNext?: () => void;
  onBack?: () => void;
  hint?: React.ReactNode;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur print:hidden lg:static lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
      <div className="mx-auto flex max-w-[1200px] items-center gap-3">
        {back ? (
          <Link href={back.href} onClick={onBack} className="btn btn-ghost">
            ← <span className="hidden sm:inline">{back.label}</span><span className="sr-only sm:hidden">{back.label}</span>
          </Link>
        ) : (
          <span />
        )}
        <p className="hidden flex-1 text-center text-muted sm:block">{hint}</p>
        <Link href={next.href} onClick={onNext} data-tour={next.tour} className="btn btn-primary ml-auto min-w-[12rem] flex-1 text-lg sm:flex-none">
          {next.label} →
        </Link>
      </div>
    </div>
  );
}

/** Loading / not-found states shared by every stage. Renders children only when the recipe is ready. */
export function RecipeGate({ flow, children }: { flow: RecipeFlow; children: (f: RecipeFlow & { recipe: NonNullable<RecipeFlow["recipe"]>; original: NonNullable<RecipeFlow["original"]> }) => React.ReactNode }) {
  if (!flow.hydrated || flow.status === "loading" || (!flow.recipe && flow.status !== "missing")) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10" aria-busy="true">
        <DadiSays mood="thinking">Opening my recipe book…</DadiSays>
      </div>
    );
  }
  if (!flow.recipe || !flow.original) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-10">
        <DadiSays mood="concerned">
          <p className="font-bold">I can&rsquo;t find this recipe in my book.</p>
          <p className="text-muted">It may have been removed by the creator, or it was saved on another phone.</p>
        </DadiSays>
        <Link href="/" className="btn btn-primary">Add a recipe</Link>
      </div>
    );
  }
  return <>{children(flow as never)}</>;
}

/** Page frame for a stage: generous whitespace, stage bar on top, Back/Next at the bottom. */
export function StageFrame({ id, current, onGo, children, footer }: { id: string; current: RecipeStage; onGo?: (s: RecipeStage) => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-4 pb-32 pt-4 sm:px-6 lg:h-full lg:px-8 lg:pb-6 lg:pt-5">
      <StageNav id={id} current={current} onGo={onGo} />
      <div className="mt-6 flex-1 lg:relative lg:mt-8 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">{children}</div>
      {footer}
    </div>
  );
}
