import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/TopNav";
import { I18nProvider } from "@/lib/i18n";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ScentStation — Rewrite Foundation",
  description:
    "Multi-brand automated perfume sampling platform — rewrite-main foundation status and development roadmap.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi" className={plusJakarta.variable}>
      <body className="min-h-screen bg-[#0B0D14] text-slate-100 antialiased">
        <I18nProvider>
          <TopNav />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
