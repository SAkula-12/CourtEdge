import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navigation } from "@/components/Navigation";
import { GuestRuntime } from "@/components/guest/GuestRuntime";
const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://court-edge-lilac.vercel.app"),
  title: "CourtEdge | Tennis Match Scoring & AI Coach",
  description: "Score tennis matches courtside in seconds with offline stats, momentum charts, and AI Coach insights — no sign-up required.",
  openGraph: {
    title: "CourtEdge | Tennis Match Scoring & AI Coach",
    description: "Score tennis matches courtside in seconds with offline stats, momentum charts, and AI Coach insights — no sign-up required.",
    url: "https://court-edge-lilac.vercel.app/?guest=1",
    siteName: "CourtEdge",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "CourtEdge | Tennis Match Scoring & AI Coach",
    description: "Score tennis matches courtside in seconds with offline stats, momentum charts, and AI Coach insights.",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/apple-icon",
  },
  appleWebApp: {
    capable: true,
    title: "CourtEdge",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className={`${inter.className} min-h-screen`} style={{ "--font-inter": inter.style.fontFamily } as React.CSSProperties}>
        <GuestRuntime />
        <Navigation />
        <main id="main-content" className="ce-main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
