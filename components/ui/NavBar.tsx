"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { openTutorial } from "./Tutorial";
import { Nex } from "./Nex";
import { LangToggle } from "./LangToggle";

const LINKS = [
  { href: "/library", label: "My recipes", icon: "📒" },
  { href: "/pricing", label: "Plans", icon: "⭐" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

const fullScreen = (path: string | null) => Boolean(path?.includes("/cook") || path?.startsWith("/helper"));
// Recipe stages use every pixel (no page scroll); legal links stay on every other page.
const recipeStage = (path: string | null) => Boolean(path?.startsWith("/r/"));

export function NavBar() {
  const path = usePathname();
  if (fullScreen(path)) return null; // cook mode + the house cook's page are full-screen
  return (
    <header className="sticky top-0 z-30 shrink-0 print:hidden border-b border-border bg-background/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-4 py-1.5 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight" aria-label="Cook with nex — home">
          <Nex mood="idle" size={34} round />
          <span className="hidden whitespace-nowrap sm:inline">
            Cook with <span className="text-primary">nex</span>
          </span>
        </Link>
        <ul className="flex min-w-0 items-center gap-0.5 sm:gap-1">
          {/* Recipe pages put Listen / Hands-free here. */}
          <li id="nav-voice-slot" className="flex items-center gap-1 empty:hidden" />
          <li>
            <LangToggle />
          </li>
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={clsx("btn btn-sm !px-2 sm:!px-3", path === l.href ? "bg-surface-2" : "hover:bg-surface-2")} aria-current={path === l.href ? "page" : undefined}>
                <span aria-hidden>{l.icon}</span>
                <span className="hidden sm:inline">{l.label}</span>
                <span className="sr-only sm:hidden">{l.label}</span>
              </Link>
            </li>
          ))}
          <li>
            <button type="button" className="btn btn-sm !px-2 hover:bg-surface-2 sm:!px-3" onClick={openTutorial}>
              <span aria-hidden>❓</span>
              <span className="hidden sm:inline">How it works</span>
              <span className="sr-only sm:hidden">How it works</span>
            </button>
          </li>
        </ul>
      </nav>
    </header>
  );
}

export function Footer() {
  const path = usePathname();
  if (fullScreen(path) || recipeStage(path)) return null;
  return (
    <footer className="mx-auto w-full max-w-[1440px] shrink-0 print:hidden px-4 py-2 text-xs text-muted lg:px-8">
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <span>Recipes belong to their creators. We never re-host videos.</span>
        <Link className="underline" href="/privacy">Privacy</Link>
        <Link className="underline" href="/terms">Terms</Link>
        <Link className="underline" href="/takedown">Creator takedown</Link>
        <Link className="underline" href="/demo">Demo</Link>
        <span>Not medical advice.</span>
      </p>
    </footer>
  );
}
