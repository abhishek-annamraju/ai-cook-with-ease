"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLibrary, streak } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { mealFor, pickForMeal, upcomingFestival, weatherNudge } from "@/lib/nudges";
import { DadiSays } from "@/components/ui/Dadi";

const GREET: Record<string, { en: string; hinglish: string }> = {
  breakfast: { en: "Good morning! What's for nashta?", hinglish: "Good morning beta! Nashte mein kya banayein?" },
  lunch: { en: "Lunch time! Let's make something nice.", hinglish: "Khaana ka time ho gaya! Kya banayein aaj?" },
  snack: { en: "Chai time! Something crispy?", hinglish: "Chai ka time! Kuch garam-garam ho jaaye?" },
  dinner: { en: "What shall we cook for dinner?", hinglish: "Raat ke khaane mein kya banayein, beta?" },
};

export function HomeGreeting() {
  const [hour, setHour] = useState<number | null>(null);
  const language = usePrefs((s) => s.language);
  useEffect(() => setHour(new Date().getHours()), []);
  const meal = mealFor(hour ?? 12);
  const g = GREET[meal];
  return (
    <DadiSays mood="happy" size={64}>
      <p className="font-display text-lg font-bold leading-tight">{language === "en" ? g.en : g.hinglish}</p>
      <p className="text-muted">Paste a recipe video and I&rsquo;ll turn it into steps you can actually cook from — and cook along with you.</p>
    </DadiSays>
  );
}

export function HomeNudges() {
  const items = useLibrary((s) => s.items);
  const cookDays = useLibrary((s) => s.cookDays);
  const region = usePrefs((s) => s.region);
  const [now, setNow] = useState<Date | null>(null);
  const [weather, setWeather] = useState<ReturnType<typeof weatherNudge> | null>(null);
  const [wxState, setWxState] = useState<"idle" | "loading" | "denied">("idle");
  useEffect(() => setNow(new Date()), []);

  const all = useMemo(() => Object.values(items).sort((a, b) => (b.lastCookedAt ?? b.savedAt).localeCompare(a.lastCookedAt ?? a.savedAt)), [items]);
  if (!now) return null;
  const fest = upcomingFestival(now, 21, region);
  const meal = mealFor(now.getHours());
  const picks = pickForMeal(all.filter((x) => x.saved).map((x) => ({ ...x.recipe, title: x.customName ?? x.recipe.title })), meal);
  const s = streak(cookDays);

  function askWeather() {
    if (!navigator.geolocation) return setWxState("denied");
    setWxState("loading");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          // Open-Meteo: free, no key. Coordinates are rounded and not stored.
          const lat = pos.coords.latitude.toFixed(1);
          const lon = pos.coords.longitude.toFixed(1);
          const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation`);
          const j = await r.json();
          setWeather(weatherNudge(j.current.temperature_2m, j.current.precipitation > 0));
          setWxState("idle");
        } catch {
          setWxState("denied");
        }
      },
      () => setWxState("denied"),
      { timeout: 8000, maximumAge: 3_600_000 },
    );
  }

  return (
    <div className="space-y-3">
      {s > 0 && (
        <p className="card px-4 py-3 font-semibold">🔥 {s}-day cooking streak! {s >= 3 ? "Dadi is very proud." : "Keep it going."}</p>
      )}
      {fest && (
        <div className="card px-4 py-3">
          <p className="font-semibold">
            🪔 {fest.name} {fest.inDays === 0 ? "is today!" : `${fest.approx ? "is around" : "is in"} ${fest.inDays} day${fest.inDays === 1 ? "" : "s"}`}
            {fest.vrat ? " — vrat-friendly recipes help." : ""}
          </p>
          <p className="text-sm text-muted">Traditional: {fest.dishes.join(", ")}. {fest.approx ? "Dates vary by region — check your panchang." : ""}</p>
        </div>
      )}
      {picks.length > 0 && (
        <div className="card px-4 py-3">
          <p className="font-semibold">From your recipes, good for {meal}:</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {picks.map((p) => (
              <li key={p.id}><Link className="chip" href={`/r/${p.id}`}>{p.title}</Link></li>
            ))}
          </ul>
        </div>
      )}
      <div className="card px-4 py-3">
        {weather ? (
          <p><span className="font-semibold">☁️ {weather.line}</span> <span className="text-muted">Ideas: {weather.ideas.join(", ")}.</span></p>
        ) : (
          <button className="btn btn-ghost btn-sm" onClick={askWeather} disabled={wxState === "loading"}>
            {wxState === "loading" ? "Checking the sky…" : wxState === "denied" ? "Couldn't check the weather" : "☁️ What suits today's weather?"}
          </button>
        )}
      </div>
      {all.length > 0 && (
        <div>
          <h2 className="mb-2 font-display text-lg font-bold">Recently opened</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {all.slice(0, 4).map((x) => (
              <li key={x.recipe.id}>
                <Link href={`/r/${x.recipe.id}`} className="card flex items-center gap-3 p-2 hover:bg-surface-2">
                  {x.recipe.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={x.recipe.thumbnailUrl} alt="" className="h-14 w-20 rounded-lg object-cover" loading="lazy" />
                  ) : (
                    <span className="grid h-14 w-20 place-items-center rounded-lg bg-surface-2 text-2xl" aria-hidden>🍲</span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{x.customName ?? x.recipe.title}</span>
                    <span className="block truncate text-sm text-muted">by {x.recipe.creator.name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
