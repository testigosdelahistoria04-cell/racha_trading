import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { PwaInstallListener } from "@/components/pwa/PwaInstallListener";
import { ServiceWorkerRegistrar } from "@/components/pwa/ServiceWorkerRegistrar";

export const metadata: Metadata = {
  title: {
    default: "Racha — Diario de trading",
    template: "%s · Racha",
  },
  description:
    "Gestor y diario de trading multi-cuenta. Registra tus operaciones reales, revisa tu riesgo en R y entiende tu proceso.",
  applicationName: "Racha",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Racha",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
    date: false,
    url: false,
  },
  keywords: ["trading", "diario de trading", "gestor de riesgo", "R múltiplo", "PWA"],
  openGraph: {
    type: "website",
    locale: "es_CO",
    siteName: "Racha",
    title: "Racha — Diario de trading",
    description:
      "Un diario para el trader que quiere entender su ventaja. Multi-cuenta, riesgo en R y datos solo reales.",
  },
  twitter: {
    card: "summary",
    title: "Racha — Diario de trading",
    description:
      "Un diario para el trader que quiere entender su ventaja. Multi-cuenta, riesgo en R y datos solo reales.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050806",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark" suppressHydrationWarning>
      <body>
        {children}
        <PwaInstallListener />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
