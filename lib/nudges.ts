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

/** Part of the day for food ideas (late night is its own thing: quick, light, no big cooking). */
export type DayPart = "breakfast" | "lunch" | "snack" | "dinner" | "lateNight";
export function dayPart(hour: number): DayPart {
  if (hour >= 23 || hour < 5) return "lateNight";
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}

type Sky = "rain" | "hot" | "cold" | "mild";
const IDEAS: Record<DayPart, Record<Sky, string[]>> = {
  breakfast: {
    rain: ["masala chai", "aloo paratha", "besan chilla"],
    hot: ["poha", "curd rice", "fruit chaat"],
    cold: ["aloo paratha", "upma", "adrak chai"],
    mild: ["poha", "upma", "besan chilla"],
  },
  lunch: {
    rain: ["khichdi", "rajma chawal", "kadhi chawal"],
    hot: ["curd rice", "lemon rice", "kachumber salad"],
    cold: ["sarson ka saag", "dal makhani", "veg pulao"],
    mild: ["rajma chawal", "veg pulao", "chole"],
  },
  snack: {
    rain: ["pakode", "bhutta", "masala chai"],
    hot: ["aam panna", "bhel puri", "chaas"],
    cold: ["samosa", "tomato soup", "adrak chai"],
    mild: ["veg sandwich", "aloo tikki", "masala chai"],
  },
  dinner: {
    rain: ["khichdi", "dal tadka", "tomato soup"],
    hot: ["curd rice", "moong dal", "lauki sabzi"],
    cold: ["dal makhani", "gajar ka halwa", "palak paneer"],
    mild: ["paneer bhurji", "dal tadka", "veg pulao"],
  },
  lateNight: {
    rain: ["masala maggi", "bread pakoda", "masala chai"],
    hot: ["mango milkshake", "fruit chaat", "cold coffee"],
    cold: ["masala maggi", "haldi doodh", "cheese toast"],
    mild: ["masala maggi", "cheese toast", "egg bhurji"],
  },
};
const LINES: Record<DayPart, Record<Sky, string>> = {
  breakfast: { rain: "Rainy morning — something warm to start the day?", hot: "A warm morning — keep breakfast light.", cold: "Chilly morning — a hot breakfast?", mild: "Good morning! Breakfast ideas:" },
  lunch: { rain: "Rainy afternoon — comfort food for lunch?", hot: "It's hot — a cool, easy lunch?", cold: "Cold out — a hearty lunch?", mild: "Lunch ideas for today:" },
  snack: { rain: "It's raining — perfect for something hot and crispy.", hot: "Hot afternoon — something cooling?", cold: "Chilly evening — a hot snack and chai?", mild: "Snack time ideas:" },
  dinner: { rain: "Rainy night — something warm and simple for dinner?", hot: "Warm evening — a light dinner?", cold: "Cold night — something warm for the soul.", mild: "Dinner ideas for tonight:" },
  lateNight: { rain: "Late and rainy — a quick midnight snack?", hot: "Late night and warm — something cool and quick?", cold: "Late and chilly — a quick warm snack?", mild: "Up late? Quick midnight snacks:" },
};

/** Food ideas for the weather *and* the time of day (late at night: quick snacks, not a full meal). */
export function weatherNudge(tempC: number, rain: boolean, hour = new Date().getHours()): { line: string; ideas: string[]; part: DayPart } {
  const sky: Sky = rain ? "rain" : tempC >= 32 ? "hot" : tempC <= 15 ? "cold" : "mild";
  const part = dayPart(hour);
  return { line: LINES[part][sky], ideas: IDEAS[part][sky], part };
}
