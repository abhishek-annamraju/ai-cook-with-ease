import { describe, expect, it } from "vitest";
import { demoRecipeById } from "@/lib/demo";
import { derivePrep } from "./prep";

describe("derivePrep", () => {
  it("builds a prep checklist for dal tadka", () => {
    const tasks = derivePrep(demoRecipeById("demo")!);
    const kinds = tasks.map((t) => t.kind);
    expect(kinds).toEqual(["ahead", "equipment", "chop", "arrange"]);
    expect(tasks[0]).toMatchObject({ title: "Soak the dal 30 minutes before cooking.", timerSec: 1800 });
    expect(tasks.find((t) => t.kind === "chop")!.items.map((i) => i.text)).toEqual(["lehsun — chopped", "pyaaz — finely chopped"]);
    expect(tasks.find((t) => t.kind === "arrange")!.items[0].text).toBe("jeera — when the ghee is hot");
  });
  it("measures spices that aren't part of the tadka", () => {
    const tasks = derivePrep(demoRecipeById("demo-paneer")!);
    expect(tasks.find((t) => t.kind === "measure")?.items.map((i) => i.text)).toEqual(expect.arrayContaining(["kashmiri chilli powder", "kasuri methi"]));
  });
  it("keeps simple recipes short (chai: just crush the ginger and cardamom)", () => {
    const tasks = derivePrep(demoRecipeById("demo-chai")!);
    expect(tasks.map((t) => t.kind)).toEqual(["chop"]);
    expect(tasks[0].items.map((i) => i.text)).toEqual(["adrak — crushed", "elaichi — crushed"]);
  });
});
