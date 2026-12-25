import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { appConfig } from "@/server/config/env";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const name = appConfig.appName;
  return {
    title: {
      default: `${name} — Invoice, Kas & Laporan Keuangan`,
      template: `%s | ${name}`,
    },
    description:
      "Aplikasi invoice digital, kas & bank, biaya operasional, dan laporan keuangan otomatis untuk berbagai jenis usaha.",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: name,
    },
    icons: {
      icon: "/icons/icon-192.png",
      apple: "/icons/icon-192.png",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0F766E",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={plusJakarta.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900">
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
