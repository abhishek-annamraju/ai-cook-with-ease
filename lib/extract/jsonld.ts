/** Reads schema.org Recipe JSON-LD from a web page and turns it into clean text for the extractor. */

export interface PageRecipe {
  title: string | null;
  author: string | null;
  siteName: string | null;
  image: string | null;
  text: string; // ingredients + method as plain text, or the page text when there's no JSON-LD
  hasJsonLd: boolean;
}

type Json = Record<string, unknown>;

function flatten(node: unknown): Json[] {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (node && typeof node === "object") {
    const o = node as Json;
    const out: Json[] = [o];
    if (o["@graph"]) out.push(...flatten(o["@graph"]));
    return out;
  }
  return [];
}

const isRecipe = (o: Json) => {
  const t = o["@type"];
  return t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"));
};

const str = (v: unknown): string | null => {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return str(v[0]);
  if (v && typeof v === "object") return str((v as Json).name ?? (v as Json).url ?? (v as Json).text);
  return null;
};

function instructions(v: unknown): string[] {
  if (typeof v === "string") return v.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(v)) return v.flatMap(instructions);
  if (v && typeof v === "object") {
    const o = v as Json;
    if (o["@type"] === "HowToSection") return [`## ${str(o.name) ?? "Section"}`, ...instructions(o.itemListElement)];
    return instructions(o.text ?? o.name);
  }
  return [];
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|title|head)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function meta(html: string, prop: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=(["'])(.*?)\\1`, "i");
  const re2 = new RegExp(`<meta[^>]+content=(["'])(.*?)\\1[^>]*(?:property|name)=["']${prop}["']`, "i");
  return decode(html.match(re)?.[2] ?? html.match(re2)?.[2] ?? "") || null;
}

export function parsePage(html: string): PageRecipe {
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const b of blocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(b[1].trim());
    } catch {
      continue;
    }
    const recipe = flatten(parsed).find(isRecipe);
    if (!recipe) continue;
    const ingredients = (Array.isArray(recipe.recipeIngredient) ? recipe.recipeIngredient : []).map((x) => decode(String(x)));
    const steps = instructions(recipe.recipeInstructions).map(decode);
    const lines = [
      `Title: ${str(recipe.name) ?? ""}`,
      recipe.recipeYield ? `Servings/yield: ${str(recipe.recipeYield)}` : "",
      recipe.prepTime ? `Prep time: ${str(recipe.prepTime)}` : "",
      recipe.cookTime ? `Cook time: ${str(recipe.cookTime)}` : "",
      recipe.description ? `Description: ${decode(str(recipe.description) ?? "")}` : "",
      "Ingredients:",
      ...ingredients.map((i) => `- ${i}`),
      "Method:",
      ...steps.map((s, i) => (s.startsWith("## ") ? s : `${i + 1}. ${s}`)),
    ].filter(Boolean);
    return {
      title: str(recipe.name),
      author: str(recipe.author),
      siteName: meta(html, "og:site_name"),
      image: str(recipe.image),
      text: lines.join("\n"),
      hasJsonLd: true,
    };
  }
  return {
    title: meta(html, "og:title") ?? html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() ?? null,
    author: meta(html, "author") ?? meta(html, "article:author"),
    siteName: meta(html, "og:site_name"),
    image: meta(html, "og:image"),
    text: htmlToText(html).slice(0, 40_000),
    hasJsonLd: false,
  };
}
