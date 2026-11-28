import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navigation } from "@/components/Navigation";
const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CourtEdge | Tennis Match Workspace",
  description: "Local-first tennis match scoring and player development workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen`} style={{ "--font-inter": inter.style.fontFamily } as React.CSSProperties}>
        <Navigation />
        <main id="main-content" className="ce-main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
