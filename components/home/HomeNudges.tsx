"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { useLibrary, streak } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { mealFor, pickForMeal, upcomingFestival, weatherNudge } from "@/lib/nudges";
import { Nex, NexSays } from "@/components/ui/Nex";
import { moodForHour, type NexMood } from "@/lib/nex";

const GREET: Record<string, { en: string; hinglish: string }> = {
  breakfast: { en: "Good morning! What's for breakfast?", hinglish: "Good morning! Nashte mein kya banayein?" },
  lunch: { en: "Lunch time! Let's make something nice.", hinglish: "Khaana ka time ho gaya! Kya banayein aaj?" },
  snack: { en: "Snack time! Something warm and crispy?", hinglish: "Chai ka time! Kuch garam-garam ho jaaye?" },
  dinner: { en: "What shall we cook for dinner?", hinglish: "Raat ke khaane mein kya banayein?" },
};

export function HomeGreeting() {
  const hydrated = useHydrated();
  const hour = hydrated ? new Date().getHours() : null;
  const language = usePrefs((s) => s.language);
  const meal = mealFor(hour ?? 12);
  const g = GREET[meal];
  return (
    <NexSays mood={hour == null ? "hello" : moodForHour(hour)} seed={hydrated ? new Date().getDate() : 0} size={72}>
      <p className="font-display text-lg font-bold leading-tight">{language === "en" ? g.en : g.hinglish}</p>
      <p className="text-muted">Paste a recipe video. I&rsquo;ll cook it with you.</p>
    </NexSays>
  );
}

/** A YouTube search for a dish, so the cook can pick a video and paste it here. */
const findVideo = (dish: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${dish} recipe`)}`;

function IdeaChips({ ideas }: { ideas: string[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {ideas.map((d) => (
        <li key={d}>
          <a className="chip !min-h-[32px] text-sm hover:bg-surface-2" href={findVideo(d)} target="_blank" rel="noopener" aria-label={`Find a ${d} recipe video on YouTube`}>
            {d} <span aria-hidden>↗</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

type Wx = { tempC: number; line: string; ideas: string[]; place?: string | null };
type WxFail = "denied" | "unavailable" | "timeout" | "failed";
const WX_KEY = "gk-weather";
const CITY_KEY = "gk-weather-city"; // set when the cook types a city (so we never need location again)
const weatherMood = (t: number, line: string): NexMood => (/rain/i.test(line) || t <= 15 ? "cozy" : t >= 32 ? "spicy" : "happy");

/** Open-Meteo (free, no key). Coordinates are rounded to ~10 km and never stored. */
async function fetchWeather(lat: number, lon: number, place: string | null): Promise<Wx> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&current=temperature_2m,precipitation`);
  if (!r.ok) throw new Error("weather");
  const j = await r.json();
  const t = Math.round(j.current.temperature_2m);
  const wx = { tempC: t, place, ...weatherNudge(t, j.current.precipitation > 0) };
  sessionStorage.setItem(WX_KEY, JSON.stringify({ at: Date.now(), wx }));
  return wx;
}

/** Weather for a typed city (Open-Meteo geocoding), for when the browser can't give a location. */
async function weatherForCity(city: string): Promise<Wx> {
  const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en`);
  const j = await g.json();
  const hit = j.results?.[0];
  if (!hit) throw new Error("city");
  localStorage.setItem(CITY_KEY, hit.name);
  return fetchWeather(hit.latitude, hit.longitude, hit.name);
}

function requestWeather(onDone: (wx: Wx) => void, onFail: (s: WxFail) => void) {
  navigator.geolocation.getCurrentPosition(
    (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude, null).then(onDone, () => onFail("failed")),
    (err) => onFail(err.code === err.PERMISSION_DENIED ? "denied" : err.code === err.TIMEOUT ? "timeout" : "unavailable"),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 3_600_000 },
  );
}

/** "Type your city" — used when location is off, unavailable or slow. */

export function HomeNudges() {
  const items = useLibrary((s) => s.items);
  const cookDays = useLibrary((s) => s.cookDays);
  const region = usePrefs((s) => s.region);
  const hydrated = useHydrated();
  const [weather, setWeather] = useState<Wx | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const c = JSON.parse(sessionStorage.getItem(WX_KEY) ?? "null");
      return c && Date.now() - c.at < 3 * 3_600_000 ? c.wx : null;
    } catch {
      return null;
    }
  });
  // Today's weather: ask for location once (the browser shows its own permission prompt).
  // A city the cook typed before wins (no location prompt at all).
  useEffect(() => {
    if (weather) return;
    const city = localStorage.getItem(CITY_KEY);
    const done = (wx: Wx) => setWeather(wx);
    const t = setTimeout(() => {
      if (city) weatherForCity(city).then(done, () => {});
      // Only when location is already allowed: the home page never pops a permission prompt.
      else void navigator.permissions?.query({ name: "geolocation" }).then((st) => st.state === "granted" && requestWeather(done, () => {}), () => {});
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const all = useMemo(() => Object.values(items).sort((a, b) => (b.lastCookedAt ?? b.savedAt).localeCompare(a.lastCookedAt ?? a.savedAt)), [items]);
  if (!hydrated) return null;
  const now = new Date();
  const fest = upcomingFestival(now, 21, region);
  const meal = mealFor(now.getHours());
  const picks = pickForMeal(all.filter((x) => x.saved).map((x) => ({ ...x.recipe, title: x.customName ?? x.recipe.title })), meal);
  const s = streak(cookDays);


  return (
    <div className="space-y-3">
      {s > 0 && (
        <p className="card px-4 py-3 font-semibold">🔥 {s}-day streak!</p>
      )}
      {fest && (
        <div className="card px-4 py-3">
          <p className="flex items-center gap-2 font-semibold">
            <Nex mood="excited" seed={fest.name} size={36} round />
            {fest.name} {fest.inDays === 0 ? "today!" : `in ${fest.approx ? "~" : ""}${fest.inDays} day${fest.inDays === 1 ? "" : "s"}`}
          </p>
          <p className="text-sm text-muted">Tap a dish to find a video:</p>
          <IdeaChips ideas={fest.dishes} />
        </div>
      )}
      {picks.length > 0 && (
        <div className="card px-4 py-3">
          <p className="font-semibold">Good for {meal}</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {picks.map((p) => (
              <li key={p.id}><Link className="chip" href={`/r/${p.id}`}>{p.title}</Link></li>
            ))}
          </ul>
        </div>
      )}
      {/* Weather ideas only when the weather is already known: no location prompt, no city form on the home page. */}
      {weather && (
        <div className="card px-4 py-3">
          <p className="flex items-center gap-2 font-semibold">
            <Nex mood={weatherMood(weather.tempC, weather.line)} size={36} round />
            <span>{weather.place ? `${weather.place} · ` : ""}{weather.tempC}°C · {weather.line}</span>
          </p>
          <IdeaChips ideas={weather.ideas} />
        </div>
      )}
      {all.length > 0 && (
        <div>
          <h2 className="mb-2 font-display text-lg font-bold">Recent</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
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
                    <span className="block truncate text-sm text-muted">{x.recipe.creator.name}</span>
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
