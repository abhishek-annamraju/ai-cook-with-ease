import type { Metadata, Viewport } from "next";
import { Baloo_2, Hind, Nunito } from "next/font/google";
import { NavBar, Footer } from "@/components/ui/NavBar";
import { SettingsSync, SETTINGS_INIT } from "@/components/ui/SettingsSync";
import { Tutorial } from "@/components/ui/Tutorial";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { PlanSheets } from "@/components/plans/PlanSheets";
import { Welcome } from "@/components/onboarding/Welcome";
import "./globals.css";

const display = Baloo_2({ variable: "--font-display", subsets: ["latin", "devanagari"], weight: ["500", "700", "800"] });
const body = Nunito({ variable: "--font-body", subsets: ["latin", "latin-ext"] });
const deva = Hind({ variable: "--font-deva", subsets: ["devanagari"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Cook with nex — cook any recipe video, hands-free",
  description: "Paste a YouTube recipe. Get an honest recipe card with a confidence score on every value, and nex, a friendly companion who cooks along with you, hands-free.",
  applicationName: "Cook with nex",
  appleWebApp: { capable: true, title: "Cook with nex", statusBarStyle: "default" },
  icons: { icon: "/nex-icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#b94e2d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} ${deva.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_INIT }} />
      </head>
      {/* Wide screens: the app fits the window (no page scroll); long lists scroll inside their own panel. Phones stack and scroll. */}
      <body className="flex min-h-dvh flex-col font-sans antialiased lg:relative lg:h-dvh lg:overflow-hidden">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">
          Skip to content
        </a>
        <SettingsSync />
        <DemoBanner />
        <NavBar />
        <main id="main" className="flex-1 lg:relative lg:min-h-0 lg:overflow-y-auto">
          {children}
        </main>
        <Footer />
        <Tutorial />
        <PlanSheets />
        <Welcome />
      </body>
    </html>
  );
}
