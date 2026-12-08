import type { Metadata, Viewport } from "next";
import { Baloo_2, Hind, Nunito } from "next/font/google";
import { NavBar, Footer } from "@/components/ui/NavBar";
import { SettingsSync, SETTINGS_INIT } from "@/components/ui/SettingsSync";
import "./globals.css";

const display = Baloo_2({ variable: "--font-display", subsets: ["latin", "devanagari"], weight: ["500", "700", "800"] });
const body = Nunito({ variable: "--font-body", subsets: ["latin", "latin-ext"] });
const deva = Hind({ variable: "--font-deva", subsets: ["devanagari"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Grandma's Kitchen — turn any recipe video into cook mode",
  description: "Paste a YouTube recipe. Get an honest recipe card with a confidence score on every value, and a warm Dadi who cooks along with you, hands-free.",
  applicationName: "Grandma's Kitchen",
  appleWebApp: { capable: true, title: "Dadi's Kitchen", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#b9400f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} ${deva.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_INIT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">
          Skip to content
        </a>
        <SettingsSync />
        <NavBar />
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
