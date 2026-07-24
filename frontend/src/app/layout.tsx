import type { Metadata } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ClientOnlyWalletProvider } from "@/components/ClientOnlyWalletProvider";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Orakel — Prediction Markets on Stellar",
  description:
    "Binary prediction markets with CPMM trading, optimistic resolution, and USDC settlement on Stellar.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ClientOnlyWalletProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </ClientOnlyWalletProvider>
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  );
}
