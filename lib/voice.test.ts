import { describe, expect, it } from "vitest";
import { matchIngredient, parseCommand, pickCommand } from "./voice";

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
    ["jeera done", { type: "check", query: "jeera" }],
    ["the onions are ready", { type: "check", query: "onions" }],
    ["chopping done", { type: "check", query: "chopping" }],
    ["tick haldi", { type: "check", query: "haldi" }],
    ["untick ghee", { type: "uncheck", query: "ghee" }],
    ["ghee nahi hai", { type: "uncheck", query: "ghee" }],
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
