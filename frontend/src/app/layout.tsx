import type { Metadata } from "next";
import { Inter, IBM_Plex_Mono, Open_Sans } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ClientOnlyWalletProvider } from "@/components/ClientOnlyWalletProvider";
import { AppTheme } from "@/components/AppTheme";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: "variable",
});

// The identity manual specifies condensed Open Sans ExtraBold as the
// interim face until the licensed Helvetica Neue display master is available.
const brandFallback = Open_Sans({
  variable: "--font-brand-fallback",
  subsets: ["latin"],
  weight: "variable",
  axes: ["wdth"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://valantyr.xyz"),
  title: "Valantyr · Prediction markets on Stellar",
  description:
    "Every outcome has a record. Trade on Stellar, inspect proposal evidence and trace a disputed market through payout.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${plexMono.variable} ${brandFallback.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <a
          href="#main-content"
          className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-transform focus:translate-y-0"
        >
          Skip to Content
        </a>
        <AppTheme>
          <ClientOnlyWalletProvider>
            <Navbar />
            <main id="main-content" className="min-h-[60svh] flex-1 pb-20 lg:pb-0">
              {children}
            </main>
            <Footer />
          </ClientOnlyWalletProvider>
          <Toaster position="bottom-right" />
        </AppTheme>
      </body>
    </html>
  );
}
