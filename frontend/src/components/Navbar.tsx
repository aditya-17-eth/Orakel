"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletConnect } from "./WalletConnect";
import { useWallet } from "./WalletProvider";
import { ProfileBadge } from "./ProfileBadge";
import { Logo } from "./Logo";
import { ADMIN_ADDRESS } from "@/lib/stellar";
import { cn } from "@/lib/utils";

const navLinks = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/leverage", label: "Leverage" },
  { href: "/whitepaper", label: "Whitepaper" },
];

export function Navbar() {
  const pathname = usePathname();
  const { address } = useWallet();

  // The admin link only appears for the configured admin wallet; the /admin page
  // is still reachable by URL and the contract enforces admin auth regardless.
  const links =
    ADMIN_ADDRESS && address === ADMIN_ADDRESS
      ? [...navLinks, { href: "/admin", label: "Admin" }]
      : navLinks;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-10">
        <div className="flex items-center gap-8">
          <Link href="/" aria-label="Orakel home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive(link.href)
                    ? "text-foreground"
                    : "text-muted-fg hover:text-secondary-fg"
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ProfileBadge />
          <WalletConnect />
        </div>
      </div>
    </header>
  );
}
