"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const LINKS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/library", label: "My recipes", icon: "📒" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export function NavBar() {
  const path = usePathname();
  if (path?.includes("/cook") || path?.startsWith("/helper")) return null; // cook mode is full-screen
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight">
          <span aria-hidden>🍲</span> Grandma&rsquo;s Kitchen
        </Link>
        <ul className="flex gap-1">
          {LINKS.slice(1).map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={clsx("btn btn-sm", path === l.href ? "bg-surface-2" : "hover:bg-surface-2")} aria-current={path === l.href ? "page" : undefined}>
                <span aria-hidden>{l.icon}</span>
                <span className="hidden sm:inline">{l.label}</span>
                <span className="sr-only sm:hidden">{l.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}

export function Footer() {
  const path = usePathname();
  if (path?.includes("/cook") || path?.startsWith("/helper")) return null;
  return (
    <footer className="mx-auto mt-10 w-full max-w-3xl px-4 pb-10 text-sm text-muted">
      <p>Recipes belong to their creators — we only keep notes and always link back. We never copy or re-host videos.</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <Link className="underline" href="/privacy">Privacy</Link>
        <Link className="underline" href="/terms">Terms</Link>
        <Link className="underline" href="/takedown">Creator takedown</Link>
        <span>Not medical advice.</span>
      </p>
    </footer>
  );
}
