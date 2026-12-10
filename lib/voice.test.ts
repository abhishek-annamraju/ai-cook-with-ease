import { describe, expect, it } from "vitest";
import { matchIngredient, parseCommand } from "./voice";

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
