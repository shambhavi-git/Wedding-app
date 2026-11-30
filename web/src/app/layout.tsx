import { Suspense } from "react";
import { NavProgress } from "@/components/shell/NavProgress";
import type { Metadata, Viewport } from "next";
import { Cinzel, Cormorant_Garamond, Great_Vibes, Lora, Tiro_Devanagari_Hindi } from "next/font/google";
import { ToastProvider } from "@/components/ui/kit";
import { ServiceWorker } from "@/components/shell/ServiceWorker";
import { APP_NAME, APP_TAGLINE, THEME_COLOR } from "@/lib/brand";
import "./globals.css";

const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600", "700"], style: ["normal", "italic"], display: "swap" });
const cinzel = Cinzel({ variable: "--font-cinzel", subsets: ["latin"], weight: ["400", "600"], display: "swap" });
const lora = Lora({ variable: "--font-lora", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });
const vibes = Great_Vibes({ variable: "--font-vibes", subsets: ["latin"], weight: "400", display: "swap" });
const tiro = Tiro_Devanagari_Hindi({ variable: "--font-tiro", subsets: ["devanagari", "latin"], weight: "400", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} - ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "The wedding app for Indian weddings: itinerary, menus, a live photo gallery for every function, and shagun - all in one royal, beautiful place.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  viewportFit: "cover",
  width: "device-width",
  // A little zoomed out (owner's request): more of each screen fits, so setting
  // up the wedding needs less scrolling. Pinch-zoom still works.
  initialScale: 0.88,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${cormorant.variable} ${cinzel.variable} ${lora.variable} ${vibes.variable} ${tiro.variable} antialiased`}>
      <body>
        <Suspense>
          <NavProgress />
        </Suspense>
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
