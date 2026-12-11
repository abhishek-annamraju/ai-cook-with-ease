"use client";
import { IngIcon } from "@/components/ui/IngIcon";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { loadActive, useRecipe } from "@/lib/client/useRecipe";
import { speak, speechSupported, stopSpeaking } from "@/lib/client/speech";
import { Nex, NexSays } from "@/components/ui/Nex";
import { Qty } from "@/components/recipe/Qty";
import type { Recipe } from "@/lib/types";

type Lang = "hi" | "en";

/**
 * "Cook for my cook": a no-login page for the person who actually cooks (house cook, parent, sibling).
 * Pictures + big text, Hindi or English, each step read aloud. Quantities come from code, never from the translation.
 */
export function HelperView({ id, initial }: { id: string; initial: Recipe | null }) {
  const hydrated = useHydrated();
  const { recipe, status } = useRecipe(id, initial, { english: false });
  if (!hydrated || status === "loading") return <div className="mx-auto max-w-2xl px-4 py-10" aria-busy="true"><NexSays mood="reading">One moment…</NexSays></div>;
  if (!recipe) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <NexSays mood="confused">This recipe isn&rsquo;t here. Ask for a fresh link. / यह रेसिपी नहीं मिली।</NexSays>
        <Link href="/" className="btn btn-primary">Home</Link>
      </div>
    );
  }
  return <Helper recipe={loadActive(id)?.recipe ?? recipe} />;
}

function Helper({ recipe }: { recipe: Recipe }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("gk-helper-lang") as Lang) ?? "hi");
  const [hi, setHi] = useState<Record<number, string>>(() => {
    const fromRecipe = Object.fromEntries(recipe.steps.filter((s) => s.textHi).map((s) => [s.idx, s.textHi!]));
    try {
      return { ...JSON.parse(localStorage.getItem(`gk-hi-${recipe.id}`) ?? "{}"), ...fromRecipe };
    } catch {
      return fromRecipe;
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const missingHi = recipe.steps.some((s) => !hi[s.idx]);
  const ingredients = recipe.ingredients.filter((i) => !i.removed);

  async function translate() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ recipeId: recipe.id, recipe }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const map = Object.fromEntries((j.steps as Array<{ idx: number; hi: string | null }>).filter((s) => s.hi).map((s) => [s.idx, s.hi as string]));
      setHi(map);
      localStorage.setItem(`gk-hi-${recipe.id}`, JSON.stringify(map));
    } catch {
      setError("Hindi isn't available right now — showing English. / अभी हिंदी नहीं मिल रही।");
    } finally {
      setBusy(false);
    }
  }

  function choose(l: Lang) {
    setLang(l);
    localStorage.setItem("gk-helper-lang", l);
    if (l === "hi" && missingHi) void translate();
  }

  function read(idx: number, text: string) {
    if (playing === idx) {
      stopSpeaking();
      return setPlaying(null);
    }
    setPlaying(idx);
    speak(text, lang === "hi" ? "hi" : "en", { onEnd: () => setPlaying((p) => (p === idx ? null : p)), rate: 0.9 });
  }

  async function share() {
    const url = location.href;
    const text = `${recipe.title} — ${lang === "hi" ? "बनाने का तरीका" : "how to make it"}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: recipe.title, text, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
  }

  const L = lang === "hi"
    ? { need: "सामान", steps: "बनाने का तरीका", step: "स्टेप", listen: "सुनें", stop: "रोकें", by: "रेसिपी", share: "भेजें", watch: "वीडियो देखें", whistle: "सीटी", minutes: "मिनट" }
    : { need: "You need", steps: "Steps", step: "Step", listen: "Listen", stop: "Stop", by: "Recipe by", share: "Send", watch: "Watch video", whistle: "whistles", minutes: "min" };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-5 lg:h-full lg:px-8" lang={lang === "hi" ? "hi" : "en"}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1" role="group" aria-label="Language / भाषा">
          <button className="chip" aria-pressed={lang === "hi"} onClick={() => choose("hi")}>हिंदी</button>
          <button className="chip" aria-pressed={lang === "en"} onClick={() => choose("en")}>English</button>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={share}>📤 {copied ? "Link copied" : L.share}</button>
      </div>

      <header className="flex items-center gap-3">
        <Nex mood="hello" seed={recipe.id} size={64} />
        <div className="min-w-0">
        <h1 className="font-display text-3xl font-bold leading-tight">{lang === "hi" && recipe.titleHi ? recipe.titleHi : recipe.title}</h1>
        <p className="text-muted">
          {L.by}: {recipe.creator.name}
          {recipe.sourceUrl.startsWith("http") && (
            <>
              {" · "}
              <a className="font-semibold text-primary underline" href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer">{L.watch}</a>
            </>
          )}
        </p>
        </div>
      </header>

      {(busy || error || (lang === "hi" && missingHi)) && (
      <div className="space-y-2">
      {lang === "hi" && missingHi && !busy && !error && (
        <div className="card flex flex-wrap items-center gap-3 border-haldi bg-haldi-soft p-3">
          <p className="flex-1">Steps are in English. / तरीका अभी अंग्रेज़ी में है।</p>
          <button className="btn btn-primary btn-sm" onClick={() => void translate()}>हिंदी में पढ़ें</button>
        </div>
      )}
      {busy && <p aria-live="polite">हिंदी में लिख रहे हैं… / Writing it in Hindi…</p>}
      {error && <p role="alert" className="font-semibold text-chilli">{error}</p>}
      </div>
      )}

      <div className="grid gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-8">
      <section aria-labelledby="need-h" className="lg:min-h-0 lg:relative lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        <h2 id="need-h" className="mb-2 font-display text-2xl font-bold">{L.need}</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ingredients.map((g) => (
            <li key={g.id} className="card flex flex-col items-center gap-1 p-3 text-center">
              <IngIcon ing={g} size={56} />
              <span className="text-lg font-bold leading-tight">{lang === "hi" ? g.nameHi ?? g.name : g.nameEn}</span>
              {lang === "hi" && g.nameHi && <span className="text-xs text-muted">{g.name}</span>}
              <Qty ing={g} className="text-lg" />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="steps-h" className="lg:min-h-0 lg:relative lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        <h2 id="steps-h" className="mb-2 font-display text-2xl font-bold">{L.steps}</h2>
        <ol className="space-y-3">
          {recipe.steps.map((s) => {
            const text = lang === "hi" ? hi[s.idx] ?? s.eli5Text ?? s.text : s.eli5Text ?? s.text;
            const ings = s.ingredientIds.map((i) => ingredients.find((g) => g.id === i)).filter(Boolean);
            return (
              <li key={s.idx} className="card space-y-2 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-lg font-bold text-white" aria-label={`${L.step} ${s.idx + 1}`}>{s.idx + 1}</span>
                  <p className="flex-1 text-xl leading-snug">{text}</p>
                </div>
                {ings.length > 0 && (
                  <p className="flex flex-wrap gap-2 pl-[3.25rem]" aria-label={L.need}>
                    {ings.map((g) => (
                      <span key={g!.id} className="chip">
                        <IngIcon ing={g!} size={20} className="inline-block align-middle" /> {lang === "hi" ? g!.nameHi ?? g!.name : g!.name} <Qty ing={g!} />
                      </span>
                    ))}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pl-[3.25rem] text-sm">
                  {s.whistles ? <span className="chip">🔔 {s.whistles} {L.whistle}</span> : null}
                  {s.timerSec ? <span className="chip">⏱ {Math.max(1, Math.round(s.timerSec / 60))} {L.minutes}</span> : null}
                  {s.flame && <span className="chip">🔥 {s.flame}</span>}
                  {speechSupported() && (
                    <button className="btn btn-ghost btn-sm" onClick={() => read(s.idx, text)} aria-pressed={playing === s.idx}>
                      {playing === s.idx ? `⏹ ${L.stop}` : `🔊 ${L.listen}`}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      </div>
    </div>
  );
}
