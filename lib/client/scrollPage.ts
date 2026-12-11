"use client";
/** Scrolls the main list on screen (the tallest scrollable area that's visible), or the page. For "scroll down" by voice. */
export function scrollPage(dir: "down" | "up") {
  const areas = [...document.querySelectorAll<HTMLElement>("main *")].filter((e) => {
    if (e.scrollHeight <= e.clientHeight + 4) return false;
    const st = getComputedStyle(e).overflowY;
    return (st === "auto" || st === "scroll") && e.getBoundingClientRect().height > 120;
  });
  const el = areas.sort((a, b) => b.clientHeight - a.clientHeight)[0];
  const by = (dir === "down" ? 1 : -1) * Math.round((el?.clientHeight ?? window.innerHeight) * 0.8);
  if (el) el.scrollBy({ top: by, behavior: "smooth" });
  else window.scrollBy({ top: by, behavior: "smooth" });
}
