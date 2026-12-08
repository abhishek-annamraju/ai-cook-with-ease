/** Translation never sees numbers: we swap them for tokens and put them back in code. */
export function maskNumbers(text: string): { masked: string; nums: string[] } {
  const nums: string[] = [];
  const masked = text.replace(/\d+(?:[.,/]\d+)?|[½¼¾⅓⅔⅛]/g, (m) => {
    nums.push(m);
    return `⟦${nums.length}⟧`;
  });
  return { masked, nums };
}

export function unmaskNumbers(text: string, nums: string[]): string | null {
  let ok = true;
  const out = text.replace(/⟦(\d+)⟧/g, (_, i) => {
    const v = nums[Number(i) - 1];
    if (v == null) ok = false;
    return v ?? "";
  });
  // Every token must come back exactly once, and no stray digits may appear.
  const used = (text.match(/⟦\d+⟧/g) ?? []).length;
  if (!ok || used !== nums.length || /\d/.test(text.replace(/⟦\d+⟧/g, ""))) return null;
  return out;
}
