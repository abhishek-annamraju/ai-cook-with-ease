"use client";
import { useProfile } from "@/lib/client/profile";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useHydrated } from "@/lib/client/useHydrated";
import { useLibrary, streak } from "@/lib/client/library";
import { usePrefs } from "@/lib/client/prefs";
import { useRouter } from "next/navigation";
import { openDemoPay, openUpsell, usePlan } from "@/lib/client/plan";
import { dayPart, mealFor, pickForMeal, upcomingFestival, weatherNudge, type DayPart } from "@/lib/nudges";
import { Nex, NexSays } from "@/components/ui/Nex";
import { moodForHour, type NexMood } from "@/lib/nex";

const GREET: Record<string, { en: string; hinglish: string }> = {
  breakfast: { en: "Good morning! What's for breakfast?", hinglish: "Good morning! Nashte mein kya banayein?" },
  lunch: { en: "Lunch time! Let's make something nice.", hinglish: "Khaana ka time ho gaya! Kya banayein aaj?" },
  snack: { en: "Snack time! Something warm and crispy?", hinglish: "Chai ka time! Kuch garam-garam ho jaaye?" },
  dinner: { en: "What shall we cook for dinner?", hinglish: "Raat ke khaane mein kya banayein?" },
  lateNight: { en: "Up late? Let's make a quick snack.", hinglish: "Der raat? Kuch jhatpat bana lein?" },
};

export function HomeGreeting() {
  const hydrated = useHydrated();
  const hour = hydrated ? new Date().getHours() : null;
  const language = usePrefs((s) => s.language);
  const me = useProfile((s) => (s.current ? s.profiles[s.current] : null));
  const g = GREET[dayPart(hour ?? 12)];
  return (
    <NexSays mood={hour == null ? "hello" : moodForHour(hour)} seed={hydrated ? new Date().getDate() : 0} size={72}>
      <p className="font-display text-lg font-bold leading-tight">{language === "en" ? g.en : g.hinglish}</p>
      <p className="text-muted">Paste a recipe video{me ? `, ${me.name.split(" ")[0]}` : ""}. I&rsquo;ll cook it with you.</p>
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

type Wx = { tempC: number; rain?: boolean; place?: string | null };
type WxFail = "denied" | "unavailable" | "timeout" | "failed";
const WX_KEY = "gk-weather";
const CITY_KEY = "gk-weather-city"; // set when the cook types a city (so we never need location again)
const weatherMood = (t: number, rain: boolean, part: DayPart): NexMood => (part === "lateNight" ? "sleepy" : rain || t <= 15 ? "cozy" : t >= 32 ? "spicy" : "happy");

/** Open-Meteo (free, no key). Coordinates are rounded to ~10 km and never stored. */
async function fetchWeather(lat: number, lon: number, place: string | null): Promise<Wx> {
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&current=temperature_2m,precipitation`);
  if (!r.ok) throw new Error("weather");
  const j = await r.json();
  const t = Math.round(j.current.temperature_2m);
  const wx: Wx = { tempC: t, place, rain: j.current.precipitation > 0 };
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
function CityForm({ onDone, reason }: { onDone: (wx: Wx) => void; reason: WxFail }) {
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const why = {
    denied: "Location is off for this site.",
    unavailable: "Your device couldn't find its location.",
    timeout: "Finding your location took too long.",
    failed: "The weather service didn't answer.",
  }[reason];
  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!city.trim()) return;
        setBusy(true);
        setErr(null);
        try {
          onDone(await weatherForCity(city.trim()));
        } catch (x) {
          setErr(x instanceof Error && x.message === "city" ? "I couldn't find that city — try a nearby big city." : "The weather service didn't answer. Try again in a bit.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="wx-city" className="block text-sm"><span className="text-muted">☁️ {why}</span> Type your city for weather ideas:</label>
      <div className="flex gap-2">
        <input id="wx-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune" className="min-w-0 flex-1 !min-h-[40px] !py-1.5" autoComplete="address-level2" />
        <button className="btn btn-ghost btn-sm" disabled={busy || !city.trim()}>{busy ? "…" : "Show"}</button>
      </div>
      {err && <p role="alert" className="text-sm font-semibold text-chilli">{err}</p>}
    </form>
  );
}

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
  const [wxState, setWxState] = useState<"idle" | "loading" | WxFail | "done">("loading");
  // Today's weather, without popping a location prompt on arrival: a city the cook typed before, or a location
  // already allowed. Otherwise a small "weather ideas" link asks only when tapped.
  useEffect(() => {
    if (weather) return;
    const city = localStorage.getItem(CITY_KEY);
    const done = (wx: Wx) => {
      setWeather(wx);
      setWxState("done");
    };
    const t = setTimeout(() => {
      if (city) weatherForCity(city).then(done, () => setWxState("failed"));
      else if (navigator.geolocation) requestWeather(done, (f) => setWxState(f));
      else setWxState("unavailable");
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

  const gotWeather = (wx: Wx) => {
    setWeather(wx);
    setWxState("done");
  };

  const wn = weather ? weatherNudge(weather.tempC, Boolean(weather.rain), now.getHours()) : null;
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
          <FestivalPlannerLink festival={fest.name} />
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
      <div className="card px-4 py-3" aria-live="polite">
        {weather ? (
          <>
            <p className="flex items-center gap-2 font-semibold">
              <Nex mood={weatherMood(weather.tempC, Boolean(weather.rain), wn!.part)} size={44} />
              <span>{weather.place ? `${weather.place} · ` : ""}{weather.tempC}°C · {wn!.line}</span>
            </p>
            <IdeaChips ideas={wn!.ideas} />
            {weather.place && (
              <button
                className="mt-1 text-xs text-muted underline"
                onClick={() => {
                  localStorage.removeItem(CITY_KEY);
                  sessionStorage.removeItem(WX_KEY);
                  setWeather(null);
                  setWxState("unavailable");
                }}
              >
                Change city
              </button>
            )}
          </>
        ) : wxState === "idle" ? (
          <button
            className="text-sm font-semibold text-primary underline"
            onClick={() => {
              if (!navigator.geolocation) return setWxState("unavailable");
              setWxState("loading");
              requestWeather(gotWeather, (f) => setWxState(f));
            }}
          >
            ☁️ Ideas for today&rsquo;s weather
          </button>
        ) : wxState === "loading" ? (
          <p className="text-muted">☁️ Checking today&rsquo;s weather… <span className="text-sm">(allow location when asked)</span></p>
        ) : (
          <CityForm reason={wxState === "done" ? "failed" : wxState} onDone={gotWeather} />
        )}
      </div>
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

/** Pro feature entry: the festival planner. Free → the Pro sheet (once a session), else straight to Plans. */
function FestivalPlannerLink({ festival }: { festival: string }) {
  const plan = usePlan((s) => s.plan);
  const router = useRouter();
  return (
    <button
      className="mt-2 text-sm font-semibold text-primary underline"
      onClick={() => {
        if (plan !== "free") return void openDemoPay(`the ${festival} planner (coming soon in this demo)`);
        if (!openUpsell(`Plan the whole ${festival} menu — what to make, in what order, and a shopping list — with Pro.`)) router.push("/pricing");
      }}
    >
      Plan the {festival} menu <span className="rounded-full bg-primary-soft px-1.5 py-0.5 text-xs">Pro</span>
    </button>
  );
}

