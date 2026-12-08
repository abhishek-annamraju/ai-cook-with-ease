/** Engagement nudges: festival calendar, time of day, weather. Pure functions over data + saved recipes. */
import festivals from "@/data/festivals.json";

export interface Festival {
  name: string;
  date: string;
  approx?: boolean;
  vrat?: boolean;
  regions: string[];
  dishes: string[];
}

export function upcomingFestival(now = new Date(), withinDays = 21, region = "All India"): (Festival & { inDays: number }) | null {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const list = (festivals.festivals as Festival[])
    .map((f) => ({ ...f, inDays: Math.round((Date.parse(f.date) - today) / 86_400_000) }))
    .filter((f) => f.inDays >= 0 && f.inDays <= withinDays)
    .sort((a, b) => {
      const ra = a.regions.some((r) => r === region || r === "All India") ? 0 : 1;
      const rb = b.regions.some((r) => r === region || r === "All India") ? 0 : 1;
      return ra - rb || a.inDays - b.inDays;
    });
  return list[0] ?? null;
}

export type Meal = "breakfast" | "lunch" | "snack" | "dinner";

export function mealFor(hour: number): Meal {
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 15 && hour < 19) return "snack";
  return "dinner";
}

const MEAL_WORDS: Record<Meal, RegExp> = {
  breakfast: /breakfast|poha|upma|paratha|idli|dosa|chilla|cheela|uttapam|omelette|nashta/i,
  lunch: /dal|sabzi|curry|rice|pulao|biryani|rajma|chole|kadhi|lunch|thali/i,
  snack: /snack|pakora|pakoda|samosa|chaat|tikki|vada|puri|tea|chai|sandwich|bhel/i,
  dinner: /dinner|curry|dal|roti|paneer|khichdi|soup|biryani|sabzi/i,
};

export function pickForMeal<T extends { title: string; tags: string[] }>(recipes: T[], meal: Meal): T[] {
  return recipes.filter((r) => MEAL_WORDS[meal].test(`${r.title} ${r.tags.join(" ")}`)).slice(0, 3);
}

export function weatherNudge(tempC: number, rain: boolean): { line: string; ideas: string[] } {
  if (rain) return { line: "Baarish ho rahi hai! Perfect weather for something hot and crispy.", ideas: ["pakode", "masala chai", "bhutta", "khichdi"] };
  if (tempC >= 32) return { line: "It's hot outside — let's keep the kitchen cool.", ideas: ["chaas", "curd rice", "kachumber", "aam panna"] };
  if (tempC <= 15) return { line: "Thand hai! Something warm for the soul.", ideas: ["gajar ka halwa", "sarson ka saag", "soup", "adrak chai"] };
  return { line: "Lovely weather to cook something new.", ideas: ["rajma chawal", "paneer bhurji", "veg pulao"] };
}
