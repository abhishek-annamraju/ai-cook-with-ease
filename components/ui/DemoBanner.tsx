"use client";
import { usePathname, useRouter } from "next/navigation";
import { exitDemo, useDemo } from "@/lib/client/demo";
import { openTutorial } from "./Tutorial";

/** A slim strip while demo mode is on, so nobody mistakes sample data for their own. */
export function DemoBanner() {
  const demo = useDemo();
  const path = usePathname();
  const router = useRouter();
  if (!demo || path?.includes("/cook") || path?.startsWith("/helper")) return null;
  return (
    <div role="status" className="shrink-0 print:hidden border-b border-haldi bg-haldi-soft text-sm">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 lg:px-8">
        <p className="flex-1 font-semibold">🧪 Demo mode · sample recipes, no AI calls</p>
        <button className="font-semibold underline" onClick={openTutorial}>Take the tour</button>
        <button
          className="font-semibold underline"
          onClick={() => {
            exitDemo();
            router.push("/");
          }}
        >
          Exit demo
        </button>
      </div>
    </div>
  );
}
