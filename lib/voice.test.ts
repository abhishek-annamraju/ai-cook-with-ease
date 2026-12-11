import { describe, expect, it } from "vitest";
import { fromIntent, matchIngredient, parseCommand, pickCommand, worthUnderstanding } from "./voice";

describe("parseCommand", () => {
  it.each([
    ["next", "next"], ["agla", "next"], ["aage badho", "next"], ["ho gaya", "next"], ["अगला", "next"],
    ["back", "back"], ["peeche", "back"], ["पीछे", "back"],
    ["repeat", "repeat"], ["dobara", "repeat"], ["phir se bolo", "repeat"], ["दोबारा", "repeat"],
    ["timer shuru karo", "timerStart"], ["start the timer", "timerStart"],
    ["ruko", "timerPause"], ["pause", "timerPause"],
    ["help", "rescue"], ["galti ho gayi", "rescue"],
    ["ingredients", "ingredients"],
    ["banana", "none"], ["", "none"],
  ])("%s → %s", (input, type) => expect(parseCommand(input).type).toBe(type));

  it("adds time", () => {
    expect(parseCommand("add 2 more minutes")).toEqual({ type: "timerAdd", minutes: 2 });
    expect(parseCommand("do minute aur")).toEqual({ type: "timerAdd", minutes: 2 });
    expect(parseCommand("5 minute aur badhao")).toEqual({ type: "timerAdd", minutes: 5 });
    // speech to text writes "five-minute" with a hyphen (found by speech layer B)
    expect(parseCommand("Set five-minute timer")).toEqual({ type: "timerAdd", minutes: 5 });
    expect(parseCommand("set 5-minute timer")).toEqual({ type: "timerAdd", minutes: 5 });
  });

  it("how much + which ingredient", () => {
    const c = parseCommand("kitna jeera?");
    expect(c.type).toBe("howMuch");
    const list = [
      { name: "jeera", nameEn: "cumin seeds", canonical: "cumin", nameHi: "जीरा" },
      { name: "haldi", nameEn: "turmeric powder", canonical: "turmeric", nameHi: "हल्दी" },
    ];
    expect(c.type === "howMuch" && matchIngredient(c.query, list)?.canonical).toBe("cumin");
    expect(matchIngredient("how much turmeric", list)?.name).toBe("haldi");
    expect(matchIngredient("salt", list)).toBeNull();
  });

  it("routes 'nex, ...' questions to nex", () => {
    expect(parseCommand("Nex, can I use oil instead of ghee")).toEqual({ type: "ask", question: "can i use oil instead of ghee" });
    expect(parseCommand("hey nex how long do I fry the onions")).toEqual({ type: "ask", question: "how long do i fry the onions" });
    // the engine heard "next" — still a question when it reads like one
    expect(parseCommand("next how much salt goes in")).toEqual({ type: "ask", question: "how much salt goes in" });
    expect(parseCommand("next step please")).toEqual({ type: "next" });
    expect(parseCommand("nex agla")).toEqual({ type: "next" });
  });
});

describe("hands-free actions and settings", () => {
  it.each([
    ["got jeera", { type: "check", query: "jeera" }],
    ["got jeera and haldi", { type: "check", query: "jeera", more: ["haldi"] }],
    ["got the jeera, the haldi and ghee", { type: "check", query: "jeera", more: ["haldi", "ghee"] }],
    ["jeera done", { type: "check", query: "jeera" }],
    ["the onions are ready", { type: "check", query: "onions" }],
    ["chopping done", { type: "check", query: "chopping" }],
    ["tick haldi", { type: "check", query: "haldi" }],
    ["untick ghee", { type: "uncheck", query: "ghee" }],
    ["ghee nahi hai", { type: "missing", query: "ghee", said: "ghee nahi hai" }],
    ["I have everything", { type: "checkAll" }],
    ["serves 6", { type: "servings", n: 6 }],
    ["make it for six", { type: "servings", n: 6 }],
    ["4 people", { type: "servings", n: 4 }],
    ["double it", { type: "scale", factor: 2 }],
    ["half", { type: "scale", factor: 0.5 }],
    ["in grams", { type: "units", system: "metric" }],
    ["cups please", { type: "units", system: "us" }],
    ["less oil", { type: "modifier", id: "less_oil" }],
    ["make it jain", { type: "modifier", id: "jain" }],
    ["homely and simple", { type: "modifier", id: "ghar_ka" }],
    ["only and simple", { type: "modifier", id: "ghar_ka" }],
    ["make it home style", { type: "modifier", id: "ghar_ka" }],
    ["back to original", { type: "modifierOff" }],
    ["talk less", { type: "setting", key: "talkLess", value: true }],
    ["stop reading", { type: "setting", key: "voiceOn", value: false }],
    ["simple words", { type: "setting", key: "simpleSteps", value: true }],
  ])("%s", (input, cmd) => expect(parseCommand(input)).toEqual(cmd));

  it("keeps the old commands working", () => {
    expect(parseCommand("done").type).toBe("next");
    expect(parseCommand("ho gaya").type).toBe("next");
    expect(parseCommand("add 2 more minutes").type).toBe("timerAdd");
    expect(parseCommand("wait for 2 minutes").type).not.toBe("servings");
    expect(parseCommand("how much jeera").type).toBe("howMuch");
  });
});

describe("pickCommand", () => {
  it("chooses the guess that is a real command", () => {
    expect(pickCommand(["holy and gentle", "homely and simple", "only and simple"])).toBe("homely and simple");
    expect(pickCommand(["blah blah", "next"])).toBe("next");
    expect(pickCommand(["blah blah"])).toBe("blah blah");
  });
});

describe("natural ways to say next", () => {
  it.each(["let's go ahead", "go ahead", "okay let's move on", "carry on", "what's next", "I'm done", "finished", "ready", "chalo", "aage chalo", "kar liya"])("%s → next", (t) =>
    expect(parseCommand(t).type).toBe("next"),
  );
});

describe("fromIntent (the AI's answer → a command)", () => {
  it("maps valid actions", () => {
    expect(fromIntent({ action: "next" })).toEqual({ type: "next" });
    expect(fromIntent({ action: "check", item: "jeera" })).toEqual({ type: "check", query: "jeera" });
    expect(fromIntent({ action: "check", item: "jeera", items: ["jeera", "haldi"] })).toEqual({ type: "check", query: "jeera", more: ["haldi"] });
    expect(fromIntent({ action: "servings", number: 5.6 })).toEqual({ type: "servings", n: 6 });
    expect(fromIntent({ action: "modifier", modifier: "ghar_ka" })).toEqual({ type: "modifier", id: "ghar_ka" });
    expect(fromIntent({ action: "setting", setting: "talkLess", settingOn: true })).toEqual({ type: "setting", key: "talkLess", value: true });
    expect(fromIntent({ action: "ask", question: "Can I use butter?" })).toEqual({ type: "ask", question: "Can I use butter?" });
  });
  it("refuses anything malformed", () => {
    expect(fromIntent(null).type).toBe("none");
    expect(fromIntent({ action: "check" }).type).toBe("none");
    expect(fromIntent({ action: "servings", number: 500 }).type).toBe("none");
    expect(fromIntent({ action: "modifier", modifier: "delete_everything" }).type).toBe("none");
    expect(fromIntent({ action: "launch_rockets" }).type).toBe("none");
  });
  it("only sends real phrases", () => {
    expect(worthUnderstanding("um")).toBe(false);
    expect(worthUnderstanding("okay so what do we do now")).toBe(true);
  });
});

describe("'what do I do now' repeats the step", () => {
  it.each(["okay what do I do now", "where were we", "ab kya karna hai"])("%s → repeat", (t) => expect(parseCommand(t).type).toBe("repeat"));
  it("but 'what's next' still moves on", () => expect(parseCommand("what's next").type).toBe("next"));
});

describe("ticking: getting things out", () => {
  it("understands put out / took out / kept", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("I've put out the cumin and the turmeric")).toMatchObject({ type: "check", query: "cumin", more: ["turmeric"] });
    expect(parseCommand("took out the ghee")).toMatchObject({ type: "check", query: "ghee" });
    expect(parseCommand("kept the onions")).toMatchObject({ type: "check", query: "onions" });
  });
});

describe("no onion-garlic, however it is said", () => {
  it("catches Hinglish and misheard onion", async () => {
    const { parseCommand } = await import("./voice");
    for (const t of ["Bina aniyan aur garlic ke banana", "lehsun pyaaz ke bina", "without garlic please", "no onion no garlic", "pyaz aur lahsun ke bina banao", "make it onion free"]) {
      expect(parseCommand(t)).toEqual({ type: "modifier", id: "no_onion_garlic" });
    }
  });
  it("doesn't turn 'onions are missing' or 'got the garlic' into a version", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("pyaaz nahi hai").type).toBe("missing");
    expect(parseCommand("got the garlic").type).toBe("check");
    expect(parseCommand("no, I didn't add the onions yet").type).not.toBe("modifier");
  });
});

describe("undo", () => {
  it("reverses the actions that have a clear opposite", async () => {
    const { invertCommand } = await import("./voice");
    expect(invertCommand({ type: "next" })).toEqual({ type: "back" });
    expect(invertCommand({ type: "check", query: "jeera", more: ["haldi"] })).toEqual({ type: "uncheck", query: "jeera", more: ["haldi"] });
    expect(invertCommand({ type: "modifier", id: "ghar_ka" })).toEqual({ type: "modifierOff" });
    expect(invertCommand({ type: "setting", key: "talkLess", value: true })).toEqual({ type: "setting", key: "talkLess", value: false });
    expect(invertCommand({ type: "servings", n: 4 })).toBeNull();
  });
});

describe("groups and missing ingredients", () => {
  it("ticks a whole group", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("I have all dal ingredients")).toMatchObject({ type: "check", query: "all dal ingredients" });
    expect(parseCommand("I have everything for the tadka")).toEqual({ type: "check", query: "all tadka" });
    expect(parseCommand("got all the things for the masala")).toEqual({ type: "check", query: "all masala" });
    expect(parseCommand("I have everything")).toEqual({ type: "checkAll" });
  });
  it("tells missing apart from untick", async () => {
    const { parseCommand } = await import("./voice");
    for (const t of ["I don't have hing", "no hing at home", "hing nahi hai", "we're out of hing", "hing khatam ho gaya", "I ran out of hing"]) {
      expect(parseCommand(t), t).toMatchObject({ type: "missing", query: "hing" });
    }
    expect(parseCommand("untick hing")).toMatchObject({ type: "uncheck", query: "hing" });
    expect(parseCommand("no onion garlic")).toEqual({ type: "modifier", id: "no_onion_garlic" });
  });
  it("maps the AI's 'missing' action", async () => {
    const { fromIntent } = await import("./voice");
    expect(fromIntent({ action: "missing", item: "hing" })).toEqual({ type: "missing", query: "hing" });
    expect(fromIntent({ action: "missing", item: null })).toEqual({ type: "none" });
  });
});

describe("missing, with what the cook has instead", () => {
  it("keeps the cook's words for nex, and handles Devanagari", async () => {
    const { parseCommand, fromIntent } = await import("./voice");
    expect(parseCommand("धनिया नहीं है")).toMatchObject({ type: "missing", query: "धनिया" });
    expect(parseCommand("dhaniya nahi")).toMatchObject({ type: "missing", query: "dhaniya" });
    expect(fromIntent({ action: "missing", item: "sukhi lal mirch (red chilli powder)", question: "I don't have dry red chilli but I have green chilli. Can I use it?" })).toEqual({
      type: "missing",
      query: "sukhi lal mirch",
      said: "I don't have dry red chilli but I have green chilli. Can I use it?",
    });
  });
});

describe("cooking talk is not a command", () => {
  it("doesn't read times, whistles or amounts as servings, pause or units", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("cook for 30 minutes").type).not.toBe("servings");
    expect(parseCommand("pressure cook for 3 whistles").type).not.toBe("servings");
    expect(parseCommand("wait for 3 whistles").type).not.toBe("timerPause");
    expect(parseCommand("3 cups water").type).not.toBe("units");
    expect(parseCommand("make it for 30 people").type).not.toBe("servings"); // over 20: the AI or a tap
    expect(parseCommand("serves 6")).toEqual({ type: "servings", n: 6 });
    expect(parseCommand("wait")).toEqual({ type: "timerPause" });
    expect(parseCommand("cups please")).toEqual({ type: "units", system: "us" });
  });
});

describe("buttons by voice", () => {
  it("steps, pages, whistles and the video", async () => {
    const { parseCommand, fromIntent } = await import("./voice");
    expect(parseCommand("go to step 4")).toEqual({ type: "goto", step: 4 });
    expect(parseCommand("step three")).toEqual({ type: "goto", step: 3 });
    expect(parseCommand("take me back to the ingredients")).toEqual({ type: "goto", stage: "ingredients" });
    expect(parseCommand("ek seeti aayi")).toEqual({ type: "whistle" });
    expect(parseCommand("whistle")).toEqual({ type: "whistle" });
    expect(parseCommand("how many whistles?").type).not.toBe("whistle");
    expect(parseCommand("show me the video")).toEqual({ type: "video" });
    expect(parseCommand("nex tell me how long to fry")).toEqual({ type: "ask", question: "tell me how long to fry" });
    expect(fromIntent({ action: "goto", number: 5 })).toEqual({ type: "goto", step: 5 });
    expect(fromIntent({ action: "goto", stage: "prep" } as never)).toEqual({ type: "goto", stage: "prep" });
    expect(fromIntent({ action: "whistle" })).toEqual({ type: "whistle" });
  });
});

describe("named places", () => {
  it("go to a page by what's on it", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("go back to the cutting part")).toEqual({ type: "goto", stage: "prep" });
    expect(parseCommand("take me back to chopping")).toEqual({ type: "goto", stage: "prep" });
    expect(parseCommand("show me the shopping list")).not.toEqual({ type: "goto", stage: "prep" });
    expect(parseCommand("go to the shopping list")).toEqual({ type: "goto", stage: "ingredients" });
  });
});

describe("several versions at once, and wishes without a chip", () => {
  it("collects every version asked for", async () => {
    const { parseCommand } = await import("./voice");
    const c = parseCommand("then it should be less oily, less spicy, and no garlic");
    expect(c.type).toBe("modifier");
    const ids = c.type === "modifier" ? [c.id, ...(c.more ?? [])].sort() : [];
    expect(ids).toEqual(["less_oil", "less_spicy", "no_onion_garlic"]);
    expect(parseCommand("less oil")).toEqual({ type: "modifier", id: "less_oil" });
  });
  it("maps the AI's versions and custom wish", async () => {
    const { fromIntent } = await import("./voice");
    expect(fromIntent({ action: "modifier", modifier: "less_oil", modifiers: ["less_oil", "less_spicy"], custom: "no tomatoes" } as never)).toEqual({ type: "modifier", id: "less_oil", more: ["less_spicy"], custom: "no tomatoes" });
    expect(fromIntent({ action: "modifier", modifier: null, modifiers: [], custom: "kid-friendly" } as never)).toEqual({ type: "modifier", custom: "kid-friendly" });
    expect(fromIntent({ action: "modifier", modifier: null, modifiers: [], custom: null } as never)).toEqual({ type: "none" });
  });
});

describe("everything (else) is ready", () => {
  it("plain 'everything is ready' ticks all on the device; 'everything else' goes to the AI", async () => {
    const { parseCommand, fromIntentAll } = await import("./voice");
    expect(parseCommand("I have chopped and everything is ready")).toEqual({ type: "checkAll" });
    expect(parseCommand("only 10 minutes I'll do and I have everything else ready").type).toBe("none");
    expect(fromIntentAll({ action: "ask", question: "Can I soak it for only 10 minutes?", then: "checkAll", except: ["Soak the dal"] } as never)).toEqual([
      { type: "ask", question: "Can I soak it for only 10 minutes?" },
      { type: "checkAll", except: ["Soak the dal"] },
    ]);
  });
});

describe("filler after the ingredient", () => {
  it("'hing bhi nahi hai' is missing hing", async () => {
    const { parseCommand } = await import("./voice");
    expect(parseCommand("hing bhi nahi hai")).toMatchObject({ type: "missing", query: "hing" });
  });
});

describe("scroll by voice", () => {
  it("scrolls down or up, in English or Hindi", () => {
    expect(parseCommand("scroll down")).toEqual({ type: "scroll", dir: "down" });
    expect(parseCommand("neeche jao")).toEqual({ type: "scroll", dir: "down" });
    expect(parseCommand("scroll up")).toEqual({ type: "scroll", dir: "up" });
    expect(parseCommand("upar dikhao")).toEqual({ type: "scroll", dir: "up" });
    expect(parseCommand("show me more")).toEqual({ type: "scroll", dir: "down" });
  });
  it("doesn't steal ordinary cooking phrases", () => {
    expect(parseCommand("upar se dhaniya daalo").type).not.toBe("scroll");
    expect(parseCommand("go back").type).toBe("back");
  });
});

describe("step video by voice", () => {
  it("plays and stops this step's clip", () => {
    for (const p of ["show me", "play the video", "show me the video", "video dikhao", "watch it"]) expect(parseCommand(p).type).toBe("video");
    for (const p of ["stop the video", "close the clip", "video band karo"]) expect(parseCommand(p).type).toBe("videoStop");
  });
  it("leaves other 'show me' phrases alone", () => {
    expect(parseCommand("show me step 3")).toEqual({ type: "goto", step: 3 });
    expect(parseCommand("show me more").type).toBe("scroll");
  });
});
