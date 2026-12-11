"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { classifyLink } from "@/lib/youtube";
import { fileToBase64, streamExtract, type ExtractBody } from "@/lib/client/extract";
import { useLibrary } from "@/lib/client/library";
import { useHydrated } from "@/lib/client/useHydrated";
import { countImport, usePlan } from "@/lib/client/plan";
import { FREE_IMPORTS_PER_MONTH } from "@/lib/plans";
import { DEMO_LINKS, isDemoMode, simulateExtract, useDemo } from "@/lib/client/demo";
import { Nex } from "@/components/ui/Nex";
import { ERROR_MOOD, STAGE_MOOD } from "@/lib/nex";
import type { ErrorEvent, StreamEvent } from "@/lib/types";

type Tab = "link" | "text" | "photo";



export function ImportBox({ initialUrl }: { initialUrl?: string }) {
  const router = useRouter();
  const remember = useLibrary((s) => s.remember);
  const hydrated = useHydrated();
  const planName = usePlan((s) => s.plan);
  const monthImports = usePlan((s) => s.imports[`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`] ?? 0);
  const [tab, setTab] = useState<Tab>("link");
  const [url, setUrl] = useState(initialUrl ?? "");
  const [text, setText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [creatorName, setCreatorName] = useState("");
  const [own, setOwn] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [stage, setStage] = useState<string | null>(null); // drives nex's pose while importing
  const [error, setError] = useState<ErrorEvent | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const demo = useDemo();
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);

  async function run(body: ExtractBody) {
    setBusy(true);
    setError(null);
    setFieldError(null);
    setLines([]);
    abort.current = new AbortController();
    let finished = false;
    // Demo mode plays the same flow with sample recipes — no AI call.
    await (isDemoMode() ? simulateExtract : streamExtract)(
      body,
      (e: StreamEvent) => {
        if (e.type === "progress") {
          setLines((l) => [...l, e.message]);
          setStage(e.stage);
        }
        else if (e.type === "error") {
          finished = true;
          setError(e);
          if (e.code === "instagram_soon") {
            setTab("text");
            setSourceUrl(url);
          }
        } else if (e.type === "done") {
          finished = true;
          remember(e.recipe);
          if (!e.cached) countImport();
          sessionStorage.setItem(`gk-last-${e.recipe.id}`, JSON.stringify({ lowConfidence: e.lowConfidence, cached: e.cached }));
          router.push(`/r/${e.recipe.id}`);
        }
      },
      abort.current.signal,
    );
    if (!finished) setError({ type: "error", code: "internal", message: "The connection dropped before I finished.", hint: "Tap the button again — I'll pick it up." });
    setBusy(false);
  }

  // The guided tour types a sample link here (and clears it after).
  useEffect(() => {
    const onFill = (e: Event) => {
      const d = (e as CustomEvent<{ target: string; value: string }>).detail;
      if (d?.target === "url-input") {
        setTab("link");
        setUrl(d.value);
      }
    };
    window.addEventListener("gk-tour-fill", onFill);
    return () => window.removeEventListener("gk-tour-fill", onFill);
  }, []);

  useEffect(() => {
    if (initialUrl && !started.current) {
      started.current = true;
      void run({ url: initialUrl });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (tab === "link") {
      const k = classifyLink(url);
      if (k.kind === "invalid") return setFieldError(k.reason);
      return run({ url });
    }
    if (tab === "text") {
      if (text.trim().length < 40) return setFieldError("Paste the full recipe.");
      if (!own && (!creatorName.trim() || !sourceUrl.trim())) return setFieldError("Add the creator and source, or tick “My own recipe”.");
      return run({ text, sourceUrl: sourceUrl || undefined, creatorName: creatorName || undefined, ownRecipe: own });
    }
    if (!file) return setFieldError("Choose a photo first.");
    if (!own && (!creatorName.trim() || !sourceUrl.trim())) return setFieldError("Add the creator and source, or tick “My own recipe”.");
    try {
      const img = await fileToBase64(file);
      return run({ imageBase64: img.base64, mediaType: img.mediaType, sourceUrl: sourceUrl || undefined, creatorName: creatorName || undefined, ownRecipe: own });
    } catch {
      setFieldError("Couldn't open that photo. Try JPG or PNG.");
    }
  }

  const retryable = error && ["internal", "no_attribution", "ai_down", "rate_limited"].includes(error.code);

  return (
    <section aria-labelledby="import-title" className="card p-4 sm:p-6 lg:p-8">
      <h2 id="import-title" className="mb-4 hidden font-display text-3xl font-bold lg:block">What are we cooking?</h2>
      <div role="tablist" aria-label="How to add a recipe" data-tour="import-tabs" className="mb-4 flex w-fit max-w-full gap-2 overflow-x-auto no-scrollbar">
        {([
          ["link", "🔗 Link"],
          ["text", "📝 Text"],
          ["photo", "📷 Photo"],
        ] as const).map(([id, label]) => (
          <button key={id} role="tab" type="button" aria-selected={tab === id} aria-controls={`panel-${id}`} id={`tab-${id}`} onClick={() => { setTab(id); setFieldError(null); }}
            className={clsx("chip whitespace-nowrap", tab === id && "!bg-foreground !text-surface !border-foreground")}>
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate>
        {tab === "link" && (
          <div role="tabpanel" id="panel-link" aria-labelledby="tab-link">
            <label htmlFor="url" className="mb-1 block font-semibold">Recipe video link</label>
            <input id="url" data-tour="url-input" inputMode="url" autoComplete="off" placeholder="YouTube, Shorts or a recipe blog link" value={url} onChange={(e) => setUrl(e.target.value)}
              aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? "import-err" : undefined} disabled={busy} className="lg:!min-h-14 lg:text-lg" />
            {demo && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Sample links">
                <span className="text-sm font-semibold">Try:</span>
                {DEMO_LINKS.map((l) => (
                  <button key={l.url} type="button" className="chip !min-h-[32px] text-sm" onClick={() => { setUrl(l.url); setFieldError(null); }} disabled={busy}>
                    {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {tab !== "link" && (
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-3">
            {tab === "text" ? (
              <div>
                <label htmlFor="text" className="mb-1 block font-semibold">Paste the recipe</label>
                <textarea id="text" rows={5} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} placeholder={"Ingredients:\n1 katori toor dal\n…\nMethod:\n1. …"} />
              </div>
            ) : (
              <div>
                <label htmlFor="photo" className="mb-1 block font-semibold">Recipe photo or screenshot</label>
                <input id="photo" type="file" accept="image/*" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy} />
                <p className="mt-1 text-sm text-muted">Read once, never kept.</p>
              </div>
            )}
            <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy || own}>
              <legend className="sr-only">Who made it</legend>
              <div>
                <label htmlFor="creator" className="mb-1 block text-sm font-semibold">Creator</label>
                <input id="creator" value={creatorName} onChange={(e) => setCreatorName(e.target.value)} placeholder="@creatorname" />
              </div>
              <div>
                <label htmlFor="src" className="mb-1 block text-sm font-semibold">Source link</label>
                <input id="src" inputMode="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://instagram.com/reel/…" />
              </div>
            </fieldset>
            <label className="flex min-h-[44px] items-center gap-2 text-sm">
              <input type="checkbox" className="!min-h-0 !w-5 h-5" checked={own} onChange={(e) => setOwn(e.target.checked)} disabled={busy} />
              My own recipe
            </label>
          </div>
        )}

        {fieldError && <p id="import-err" role="alert" className="mt-2 font-semibold text-chilli">⚠️ {fieldError}</p>}

        <button type="submit" data-tour="make-btn" className="btn btn-primary mt-4 w-full text-lg lg:min-h-14 lg:text-xl" disabled={busy}>
          {busy ? "nex is on it…" : "Help me cook hands-free"}
        </button>
      </form>
      {/* The one soft prompt for the free limit: a quiet line here, never a pop-up. This demo blocks nothing. */}
      {hydrated && planName === "free" && monthImports >= FREE_IMPORTS_PER_MONTH && !busy && (
        <p className="mt-3 text-center text-sm text-muted">
          You&rsquo;ve used {monthImports} of {FREE_IMPORTS_PER_MONTH} free imports this month — this demo lets you carry on.{" "}
          <Link href="/pricing" className="font-semibold text-primary underline">See plans</Link>
        </p>
      )}
      {!busy && !demo && (
        <p className="mt-3 text-center text-sm">
          <Link href="/r/demo" className="font-semibold text-primary underline">No link? Open a sample</Link>
        </p>
      )}

      {(busy || lines.length > 0) && !error && (
        <div className="mt-4 flex items-start gap-3" aria-live="polite">
          <Nex mood={busy ? (stage && STAGE_MOOD[stage]) || "thinking" : "celebrate"} seed={lines.length} size={64} />
          <ol className="space-y-1 text-[0.98rem]">
            {lines.map((l, i) => (
              <li key={i} className={clsx(i === lines.length - 1 && busy ? "font-semibold" : "text-muted")}>
                {i === lines.length - 1 && busy ? "⏳ " : "✓ "}
                {l}
              </li>
            ))}
            {busy && !lines.length && <li className="font-semibold">⏳ Getting ready…</li>}
          </ol>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-border bg-surface-2 p-4">
          <div className="flex items-start gap-3">
            <Nex mood={ERROR_MOOD[error.code] ?? "oops"} seed={error.code} size={64} />
            <div>
              <p className="font-bold">{error.message}</p>
              {error.hint && <p className="mt-1 text-muted">{error.hint}</p>}
              {error.debug?.length ? (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-muted underline">Details (for support)</summary>
                  <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-2 text-xs">{[`${error.code}: ${error.message}`, ...error.debug].join("\n")}</pre>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm mt-2"
                    onClick={() => void navigator.clipboard?.writeText([`${error.code}: ${error.message}`, ...(error.debug ?? [])].join("\n"))}
                  >
                    Copy details
                  </button>
                </details>
              ) : null}
              {retryable && (
                <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={submit as unknown as () => void}>
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
